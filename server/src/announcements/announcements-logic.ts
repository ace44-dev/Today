import { BadRequestException, ForbiddenException } from '@nestjs/common';

/** Kimga: xodimlar, o'quvchilar yoki hammaga. */
export const AUDIENCES = ['staff', 'students', 'all'] as const;
export type Audience = (typeof AUDIENCES)[number];

/** Rahbariyat: e'lon yubora oladiganlar. */
export const AUTHOR_ROLES = ['superadmin', 'head_manager', 'hr'] as const;

/** Xodim e'lonini cheklash mumkin bo'lgan rollar (planshet va o'quvchi emas). */
export const TARGET_ROLES = ['superadmin', 'manager', 'head_manager', 'accountant', 'chief_accountant', 'teacher', 'support_teacher',
  'head_teacher', 'examiner', 'author', 'hr', 'yurist', 'warehouse', 'branch', 'sales', 'project_manager', 'publisher'] as const;

export type AnnouncementTarget = { audience: Audience; filialId: number | null; roles: string[] | null; groupIds: number[] | null };

/** E'lon turi: oddiy xabar yoki aniq kun va soati bor imtihon, tadbir, yig'ilish. */
export const KINDS = ['note', 'exam', 'event', 'meeting'] as const;
export type Kind = (typeof KINDS)[number];
export const KIND_LABEL: Record<Kind, string> = { note: 'E’lon', exam: 'Imtihon', event: 'Tadbir', meeting: 'Yig‘iliş' };

const MONTHS = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];
const WEEKDAYS = ['yakşanba', 'duşanba', 'seşanba', 'çorşanba', 'payşanba', 'juma', 'şanba'];
const TASHKENT_MS = 5 * 3600_000;
const tk = (d: Date) => new Date(d.getTime() + TASHKENT_MS);
const dayKey = (d: Date) => tk(d).toISOString().slice(0, 10);
const hm = (d: Date) => tk(d).toISOString().slice(11, 16);

/** Kun va soat (Toshkent) dan vaqt. Oddiy xabarda vaqt va joy saqlanmaydi; boshqa turda kun va soat shart va o'tgan bo'lmasin. */
export function resolveEvent(
  input: { kind?: Kind | null; eventDate?: string | null; eventTime?: string | null; place?: string | null },
  now: Date,
): { kind: Kind; eventAt: Date | null; place: string | null } {
  const kind = input.kind ?? 'note';
  if (!(KINDS as readonly string[]).includes(kind)) throw new BadRequestException('E’lon turi noto‘g‘ri.');
  if (kind === 'note') return { kind, eventAt: null, place: null };
  const date = input.eventDate ?? '';
  const time = input.eventTime ?? '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) {
    throw new BadRequestException(`${KIND_LABEL[kind]} uçun kun va soatni kiriting.`);
  }
  const eventAt = new Date(`${date}T${time}:00+05:00`);
  if (Number.isNaN(eventAt.getTime()) || dayKey(eventAt) !== date) {
    throw new BadRequestException(`${KIND_LABEL[kind]} uçun kun va soatni kiriting.`);
  }
  if (eventAt.getTime() < now.getTime() - 60_000) throw new BadRequestException('Vaqt ötib ketgan: kelgusi kun yoki soatni tanlang.');
  const place = input.place?.trim().slice(0, 160) || null;
  return { kind, eventAt, place };
}

/** "30-dekabr, çorşanba, 10:00 · Shovot, 3-xona" (Toshkent vaqti). */
export function eventLine(eventAt: Date, place: string | null): string {
  const d = tk(eventAt);
  const when = `${d.getUTCDate()}-${MONTHS[d.getUTCMonth()]}, ${WEEKDAYS[d.getUTCDay()]}, ${hm(eventAt)}`;
  return place ? `${when} · ${place}` : when;
}

function escapeHtml(value: string) {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** Telegram xabari. Eslatmada boshida "Eslatma: bugun 10:00". */
export function announcementHtml(
  a: { kind: Kind; title: string; body: string; eventAt: Date | null; place: string | null }, reminder = false,
): string {
  const preview = a.body.length > 300 ? `${a.body.slice(0, 297)}…` : a.body;
  const head = reminder && a.eventAt ? `⏰ <b>Eslatma: bugun ${hm(a.eventAt)}</b>` : `📢 <b>${KIND_LABEL[a.kind]}</b>`;
  const lines = [head, `<b>${escapeHtml(a.title)}</b>`];
  if (a.eventAt) {
    lines.push(`📅 ${eventLine(a.eventAt, null)}`);
    if (a.place) lines.push(`📍 ${escapeHtml(a.place)}`);
  }
  return `${lines.join('\n')}\n\n${escapeHtml(preview)}`;
}

/** Eslatma: tadbir kuni 07:00 dan keyin, vaqti kelmasdan, bir marta; shu kuni yozilgan e'longa eslatma kerak emas. */
export function reminderDue(row: { eventAt: Date; createdAt: Date; remindedAt: Date | null }, now: Date): boolean {
  if (row.remindedAt || row.eventAt.getTime() <= now.getTime()) return false;
  const day = dayKey(row.eventAt);
  return dayKey(now) === day && tk(now).getUTCHours() >= 7 && dayKey(row.createdAt) < day;
}

/** Muallif roliga qarab e'lon kimga borishini aniqlaydi; ruxsat bo'lmasa xato beradi. */
export function resolveTarget(
  actor: { role: string; filialId: number | null },
  input: { audience: Audience; filialId?: number | null; roles?: string[] | null; groupIds?: number[] | null },
): AnnouncementTarget {
  if (!(AUTHOR_ROLES as readonly string[]).includes(actor.role)) throw new ForbiddenException('E’lonni faqat rahbariyat yuboradi.');
  if (!(AUDIENCES as readonly string[]).includes(input.audience)) throw new BadRequestException('Kimga yuborilişi noto‘g‘ri.');
  if (actor.role === 'hr' && input.audience !== 'staff') throw new BadRequestException('HR faqat xodimlarga e’lon yuboradi.');

  // Superadmin va bosh menejer markaziy: hamma filialga yoki bittasiga; HR — xodimlarga, istalgan filial.
  const filialId = input.filialId ?? null;

  let roles: string[] | null = null;
  if (input.audience !== 'students' && input.roles?.length) {
    const unique = [...new Set(input.roles)];
    const bad = unique.filter((role) => !(TARGET_ROLES as readonly string[]).includes(role));
    if (bad.length) throw new BadRequestException(`Noma’lum rol: ${bad.join(', ')}`);
    roles = unique;
  }
  // Guruhlar faqat o'quvchilarni toraytiradi (masalan, bitta guruhning imtihoni).
  const groupIds = input.audience !== 'staff' && input.groupIds?.length ? [...new Set(input.groupIds)] : null;
  return { audience: input.audience, filialId, roles, groupIds };
}

/** E'lonni muallifi yoki superadmin o'chiradi. */
export function canDelete(actor: { id: number; role: string }, row: { createdBy: number | null }): boolean {
  return actor.role === 'superadmin' || row.createdBy === actor.id;
}
