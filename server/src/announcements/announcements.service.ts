import { BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { HrNotifyService } from '../hr/hr-notify.service.js';
import { PushService } from '../push/push.service.js';
import {
  announcementHtml, canDelete, eventLine, KIND_LABEL, reminderDue, resolveEvent, resolveTarget,
  type AnnouncementTarget, type Audience, type Kind,
} from './announcements-logic.js';

type Actor = { sub: number; role: string };

const SELECT = `
  SELECT a.id, a.title, a.body, a.audience, a.roles, a.filial_id AS "filialId", f.name AS "filialName",
         a.kind, a.event_at AS "eventAt", a.place, a.group_ids AS "groupIds",
         (SELECT array_agg(g.name ORDER BY g.name) FROM groups g WHERE g.id = ANY(a.group_ids)) AS "groupNames",
         a.created_by AS "createdBy", u.full_name AS "authorName", u.role AS "authorRole", a.created_at AS "createdAt",
         (SELECT COUNT(*)::int FROM announcement_reads r WHERE r.announcement_id = a.id) AS "readCount",
         EXISTS (SELECT 1 FROM announcement_reads r WHERE r.announcement_id = a.id AND r.user_id = $1) AS "read"
  FROM announcements a
  LEFT JOIN users u ON u.id = a.created_by
  LEFT JOIN filials f ON f.id = a.filial_id`;

/** Xodim ko'radigan e'lonlar: rahbariyat (e'lon yozuvchilar) — hammasi; boshqalar — o'z filiali/umumiy va roli mos keladiganlari. */
const VISIBLE = `a.deleted_at IS NULL AND (
  $2::text IN ('superadmin', 'head_manager', 'hr') OR a.created_by = $1
  OR (a.audience IN ('staff', 'all') AND (a.filial_id IS NULL OR a.filial_id = $3::int) AND (a.roles IS NULL OR $2::text = ANY(a.roles))))`;

@Injectable()
export class AnnouncementsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(AnnouncementsService.name);
  private timer?: NodeJS.Timeout;

  constructor(private readonly dataSource: DataSource, private readonly hrNotify: HrNotifyService, private readonly push: PushService) {}

  onModuleInit() {
    this.timer = setInterval(() => void this.remind().catch((error) => this.logger.warn(`E’lon eslatmasi: ${String(error)}`)), 10 * 60_000);
  }

  onModuleDestroy() { if (this.timer) clearInterval(this.timer); }

  private async me(userId: number) {
    const [user] = await this.dataSource.query(`SELECT id, role, filial_id AS "filialId" FROM users WHERE id = $1 AND is_active`, [userId]);
    if (!user) throw new ForbiddenException();
    return user as { id: number; role: string; filialId: number | null };
  }

  async list(actor: Actor) {
    const me = await this.me(actor.sub);
    const rows = await this.dataSource.query(`${SELECT} WHERE ${VISIBLE} ORDER BY a.created_at DESC, a.id DESC LIMIT 60`, [me.id, me.role, me.filialId]);
    return rows.map((row: { createdBy: number | null }) => ({ ...row, canDelete: canDelete(me, row) }));
  }

  async unread(actor: Actor) {
    const me = await this.me(actor.sub);
    const [row] = await this.dataSource.query(
      `SELECT COUNT(*)::int AS count FROM announcements a
        WHERE ${VISIBLE} AND a.created_by IS DISTINCT FROM $1
          AND NOT EXISTS (SELECT 1 FROM announcement_reads r WHERE r.announcement_id = a.id AND r.user_id = $1)`,
      [me.id, me.role, me.filialId]);
    return { count: row.count as number };
  }

  /** Ko'rinib turgan hamma e'lonni o'qilgan deb belgilaydi. */
  async readAll(actor: Actor) {
    const me = await this.me(actor.sub);
    await this.dataSource.query(
      `INSERT INTO announcement_reads (announcement_id, user_id)
       SELECT a.id, $1 FROM announcements a WHERE ${VISIBLE}
       ON CONFLICT DO NOTHING`,
      [me.id, me.role, me.filialId]);
    return { ok: true };
  }

  async create(actor: Actor, dto: {
    title: string; body: string; audience: Audience; filialId?: number | null; roles?: string[] | null;
    kind?: Kind | null; eventDate?: string | null; eventTime?: string | null; place?: string | null; groupIds?: number[] | null;
  }) {
    const me = await this.me(actor.sub);
    const target = resolveTarget(me, dto);
    const event = resolveEvent(dto, new Date());
    if (target.filialId != null) {
      const [filial] = await this.dataSource.query(`SELECT id FROM filials WHERE id = $1`, [target.filialId]);
      if (!filial) throw new NotFoundException('Filial topilmadi.');
    }
    if (target.groupIds) {
      const found: Array<{ id: number }> = await this.dataSource.query(
        `SELECT id FROM groups WHERE id = ANY($1::int[]) AND ($2::int IS NULL OR filial_id = $2::int)`, [target.groupIds, target.filialId]);
      if (found.length !== target.groupIds.length) throw new BadRequestException('Tanlangan guruh topilmadi yoki boşqa filialniki.');
    }
    const title = dto.title.trim();
    const body = dto.body.trim();
    const [{ id }] = await this.dataSource.query(
      `INSERT INTO announcements (title, body, audience, roles, filial_id, created_by, kind, event_at, place, group_ids)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING id`,
      [title, body, target.audience, target.roles, target.filialId, me.id, event.kind, event.eventAt, event.place, target.groupIds]);
    // Avval o'zining yozgani o'qilgan bo'lsin, keyin xabarlar fon rejimida ketadi (so'rov kutib qolmaydi).
    await this.dataSource.query(`INSERT INTO announcement_reads (announcement_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [id, me.id]);
    void this.deliver(id, me.id, { title, body, ...event }, target, false).catch((error) => this.logger.warn(`E’lon xabari yuborilmadi: ${String(error)}`));
    const [row] = await this.dataSource.query(`${SELECT} WHERE a.id = $2`, [me.id, id]);
    return { ...row, canDelete: true };
  }

  private async deliver(
    id: number, authorId: number, a: { kind: Kind; title: string; body: string; eventAt: Date | null; place: string | null },
    target: AnnouncementTarget, reminder: boolean,
  ) {
    const html = announcementHtml(a, reminder);
    const when = a.eventAt ? `${eventLine(a.eventAt, a.place)}\n` : '';
    const preview = `${when}${a.body.length > 300 ? `${a.body.slice(0, 297)}…` : a.body}`;
    const title = reminder ? `Eslatma: bugun — ${a.title}` : `${KIND_LABEL[a.kind]}: ${a.title}`;
    if (target.audience !== 'students') {
      const staffFilter = `u.is_active AND u.id <> $1 AND u.role <> 'tablet'
        AND ($2::int IS NULL OR u.filial_id = $2::int) AND ($3::text[] IS NULL OR u.role = ANY($3::text[]))`;
      await this.dataSource.query(
        `INSERT INTO user_notifications (user_id, kind, title, body)
         SELECT u.id, 'announcement', $4, $5 FROM users u WHERE ${staffFilter}`,
        [authorId, target.filialId, target.roles, title, preview]);
      const employees: Array<{ id: number }> = await this.dataSource.query(
        `SELECT e.id FROM employees e JOIN users u ON u.id = e.user_id WHERE e.status <> 'dismissed' AND ${staffFilter}`,
        [authorId, target.filialId, target.roles]);
      await this.hrNotify.toEmployees(employees.map((e) => e.id), html);
    }
    if (target.audience !== 'staff') {
      const students: Array<{ id: number }> = await this.dataSource.query(
        `SELECT s.id FROM school_students s
          WHERE s.is_active AND ($1::int IS NULL OR s.filial_id = $1::int)
            AND ($2::int[] IS NULL OR EXISTS (SELECT 1 FROM group_members m WHERE m.student_id = s.intake_id AND m.group_id = ANY($2::int[])))`,
        [target.filialId, target.groupIds]);
      await this.push.notifyStudents(students.map((s) => s.id), html);
    }
    this.logger.log(`E’lon #${id} ${reminder ? 'eslatmasi ' : ''}yuborildi.`);
  }

  /** Imtihon, tadbir va yig'ilish kuni ertalab bir marta eslatma. */
  async remind(now = new Date()) {
    const rows: Array<{
      id: number; createdBy: number | null; title: string; body: string; kind: Kind; eventAt: Date; place: string | null; createdAt: Date;
      audience: Audience; filialId: number | null; roles: string[] | null; groupIds: number[] | null;
    }> = await this.dataSource.query(
      `SELECT id, created_by AS "createdBy", title, body, kind, event_at AS "eventAt", place, created_at AS "createdAt",
              audience, filial_id AS "filialId", roles, group_ids AS "groupIds"
         FROM announcements
        WHERE deleted_at IS NULL AND kind <> 'note' AND reminded_at IS NULL AND event_at > now() AND event_at < now() + interval '1 day'`);
    for (const row of rows) {
      if (!reminderDue({ eventAt: new Date(row.eventAt), createdAt: new Date(row.createdAt), remindedAt: null }, now)) continue;
      const claimed = await this.dataSource.query(`UPDATE announcements SET reminded_at = now() WHERE id = $1 AND reminded_at IS NULL RETURNING id`, [row.id]);
      if (!claimed.length) continue;
      await this.deliver(row.id, row.createdBy ?? 0, { ...row, eventAt: new Date(row.eventAt) },
        { audience: row.audience, filialId: row.filialId, roles: row.roles, groupIds: row.groupIds }, true);
    }
  }

  async remove(actor: Actor, id: number) {
    const me = await this.me(actor.sub);
    const [row] = await this.dataSource.query(`SELECT created_by AS "createdBy" FROM announcements WHERE id = $1 AND deleted_at IS NULL`, [id]);
    if (!row) throw new NotFoundException('E’lon topilmadi.');
    if (!canDelete(me, row)) throw new ForbiddenException('Faqat muallif yoki Yoşulli öçira oladi.');
    await this.dataSource.query(`UPDATE announcements SET deleted_at = now() WHERE id = $1`, [id]);
    return { ok: true };
  }

  /** O'quvchi kabineti: o'quvchilarga yoki hammaga yozilgan, o'z filiali yoki umumiy e'lonlar. */
  async forStudent(studentId: number) {
    return this.dataSource.query(
      `SELECT a.id, a.title, a.body, a.created_at AS "createdAt", a.kind, a.event_at AS "eventAt", a.place
         FROM announcements a JOIN school_students s ON s.id = $1
        WHERE a.deleted_at IS NULL AND a.audience IN ('students', 'all') AND (a.filial_id IS NULL OR a.filial_id = s.filial_id)
          AND (a.group_ids IS NULL OR EXISTS (SELECT 1 FROM group_members m WHERE m.student_id = s.intake_id AND m.group_id = ANY(a.group_ids)))
        ORDER BY a.created_at DESC, a.id DESC LIMIT 30`,
      [studentId]);
  }
}
