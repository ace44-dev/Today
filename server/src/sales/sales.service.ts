import { BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import { awardKpi, recordKpi } from '../kpi/kpi-rules.js';
import { partnerRewardFor } from './partners-logic.js';
import { LOCK_DAYS, canWorkOn, firstMonthPaid, firstMonthRequired, firstPaymentMade, funnelCounts, isMissedCall, lockExpired, makeSlug, phoneKey, pickLead, pickUndatedLead } from './sales-logic.js';
import { notifyPartnerTelegram } from './partner-telegram.js';
import { effectiveReward, formatSum } from './partner-bot-logic.js';
import { likeTerm } from '../common/pagination.js';

const MISSED_SWEEP_MS = 10 * 60_000;

type Actor = { sub: number; role: string };
type Db = DataSource | EntityManager;

export const LEAD_STATUSES = ['new', 'no_answer', 'callback', 'interested', 'visit_planned', 'enrolled', 'rejected', 'missed'] as const;
export type LeadStatus = (typeof LEAD_STATUSES)[number];
export const CALL_RESULTS = ['no_answer', 'callback', 'interested', 'visit_planned', 'rejected', 'note'] as const;
export type CallResult = (typeof CALL_RESULTS)[number];
export const CAMPAIGN_CHANNELS = ['instagram', 'telegram', 'facebook', 'youtube', 'other'] as const;

/** Leadni qo'lda o'quvchiga bog'lay oladiganlar (sotuvchi o'zi KPI olmasligi uchun bog'lay olmaydi). */
const LINK_ROLES = ['superadmin', 'manager', 'head_manager'];

export type ChildInput = { firstName: string; lastName?: string; birthDate?: string; course?: string };
export type PublicLeadInput = { phone: string; extraPhone?: string; parentName?: string; campaign?: string; partner?: string; note?: string; children: ChildInput[] };

const LEAD_SELECT = `
  SELECT l.id, l.source, l.campaign_id AS "campaignId", c.name AS "campaignName", c.channel AS "campaignChannel",
         l.family_id AS "familyId", l.first_name AS "firstName", l.last_name AS "lastName", l.birth_date::text AS "birthDate",
         l.phone, l.extra_phone AS "extraPhone", l.parent_name AS "parentName", l.course, l.note, l.status, l.callback_at AS "callbackAt",
         l.assignee_id AS "assigneeId", a.full_name AS "assigneeName", l.student_id AS "studentId", si.full_name AS "studentName",
         l.matched_at AS "matchedAt", l.created_at AS "createdAt", l.updated_at AS "updatedAt",
         l.partner_id AS "partnerId", pt.full_name AS "partnerName", pt.kind AS "partnerKind", pt.phone AS "partnerPhone",
         (SELECT count(*)::int FROM sales_calls sc WHERE sc.lead_id = l.id) AS "calls",
         l.locked_at AS "lockedAt", l.locked_at + make_interval(days => ${LOCK_DAYS}) AS "releaseAt",
         l.visit_filial_id AS "visitFilialId", vf.name AS "visitFilialName",
         l.last_call_at AS "lastCallAt", lc.full_name AS "lastCallByName", cb.full_name AS "callbackByName",
         dup.id AS "sameBirthLeadId", dup.name AS "sameBirthLeadName", dup.same_family AS "sameBirthTwin",
         (SELECT count(*)::int FROM sales_leads o WHERE o.birth_date = l.birth_date AND o.id <> l.id) AS "sameBirthCount"
  FROM sales_leads l
  LEFT JOIN sales_campaigns c ON c.id = l.campaign_id
  LEFT JOIN sales_partners pt ON pt.id = l.partner_id
  LEFT JOIN users a ON a.id = l.assignee_id
  LEFT JOIN users lc ON lc.id = l.last_call_by
  LEFT JOIN users cb ON cb.id = l.callback_by
  LEFT JOIN filials vf ON vf.id = l.visit_filial_id
  LEFT JOIN student_intakes si ON si.id = l.student_id
  LEFT JOIN LATERAL (
    SELECT o.id, trim(o.first_name || ' ' || o.last_name) AS name,
           (o.family_id IS NOT NULL AND o.family_id = l.family_id) AS same_family
    FROM sales_leads o WHERE l.birth_date IS NOT NULL AND o.birth_date = l.birth_date AND o.id < l.id
    ORDER BY o.id LIMIT 1
  ) dup ON true`;

/** TypeORM (postgres) UPDATE ... RETURNING natijasini `[rows, count]` ko'rinishida qaytaradi: qatorlarni ajratib oladi. */
async function updateReturning<T = Record<string, unknown>>(db: Db, sql: string, params: unknown[]): Promise<T[]> {
  const result = await db.query(sql, params);
  return (Array.isArray(result) && Array.isArray(result[0]) ? result[0] : result) as T[];
}

function cleanName(value: string | undefined | null, max = 80): string {
  return (value ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
}

/** YYYY-MM-DD, kelajakda emas va 1940 dan keyin. */
function validBirthDate(value: string | undefined | null): string | null {
  if (!value) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) throw new BadRequestException('Tug‘ilgan sana noto‘g‘ri (masalan 2012-05-31).');
  const date = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value || +match[1] < 1940 || date.getTime() > Date.now()) {
    throw new BadRequestException('Tug‘ilgan sana noto‘g‘ri.');
  }
  return value;
}

/**
 * Menejer o'quvchini ro'yxatdan o'tkazganda: tug'ilgan sanasi bir xil va hali bog'lanmagan leadlar orasidan
 * ism (yoki telefon) bo'yicha mosini topadi, bog'laydi va leadni olib borgan sotuvchiga KPI yozadi.
 * Xatosi o'quvchi ro'yxatdan o'tishini to'xtatmasligi kerak — chaqiruvchi xatoni yutadi.
 */
export async function matchLeadForIntake(
  db: Db,
  intake: { id: string; fullName: string; birthDate?: string | null; phone1?: string | null; phone2?: string | null; fatherPhone?: string | null; motherPhone?: string | null },
  actorId: number | null,
): Promise<{ leadId: number | null; ambiguous: boolean }> {
  const birth = /^\d{4}-\d{2}-\d{2}$/.test(intake.birthDate ?? '') ? intake.birthDate! : null;
  const phones = [intake.phone1, intake.phone2, intake.fatherPhone, intake.motherPhone].filter((p): p is string => Boolean(p));
  const dated = birth ? await matchByBirth(db, intake, birth, phones) : { leadId: null, ambiguous: false };
  if (dated.leadId || dated.ambiguous) {
    if (dated.leadId) await linkLead(db, dated.leadId, intake.id, intake.fullName, actorId);
    return dated;
  }
  // Tug'ilgan sanasiz leadlar (hamkor anketasi): telefon bo'yicha nomzodlar, ism ham mos kelishi shart.
  const keys = [...new Set(phones.map(phoneKey).filter((k) => k.length === 9))];
  if (!keys.length) return { leadId: null, ambiguous: false };
  const undated: { id: number; firstName: string; lastName: string; phoneKey: string; extraKey: string | null }[] = await db.query(
    `SELECT id, first_name AS "firstName", last_name AS "lastName", phone_digits AS "phoneKey", extra_phone_digits AS "extraKey"
     FROM sales_leads WHERE birth_date IS NULL AND student_id IS NULL AND created_at > now() - interval '18 months'
       AND (phone_digits = ANY($1::text[]) OR extra_phone_digits = ANY($1::text[]))`,
    [keys],
  );
  const picked = pickUndatedLead(undated, { fullName: intake.fullName, phones });
  if (picked.leadId) await linkLead(db, picked.leadId, intake.id, intake.fullName, actorId);
  return picked;
}

async function matchByBirth(db: Db, intake: { fullName: string }, birth: string, phones: string[]): Promise<{ leadId: number | null; ambiguous: boolean }> {
  const candidates: { id: number; firstName: string; lastName: string; phoneKey: string; extraKey: string | null }[] = await db.query(
    `SELECT id, first_name AS "firstName", last_name AS "lastName", phone_digits AS "phoneKey", extra_phone_digits AS "extraKey"
     FROM sales_leads WHERE birth_date = $1::date AND student_id IS NULL AND created_at > now() - interval '18 months'`,
    [birth],
  );
  return pickLead(candidates, { fullName: intake.fullName, phones });
}

/** Menejer kelgan mijoz anketasini aniq lead bilan bog'laydi (bog'lanmasa false — chaqiruvchi tug'ilgan sana bo'yicha qidiradi). */
export async function linkLeadToIntake(db: Db, leadId: number, intake: { id: string; fullName: string }, actorId: number | null): Promise<boolean> {
  await linkLead(db, leadId, intake.id, intake.fullName, actorId);
  const [row] = await db.query(`SELECT 1 FROM sales_leads WHERE id = $1 AND student_id = $2`, [leadId, intake.id]);
  return Boolean(row);
}

async function linkLead(db: Db, leadId: number, studentId: string, studentName: string, actorId: number | null): Promise<void> {
  const [lead] = await updateReturning<{ assigneeId: number | null; firstName: string; lastName: string }>(db,
    `UPDATE sales_leads SET student_id = $2, matched_at = now(), matched_by = $3, status = 'enrolled', visited_at = coalesce(visited_at, now()), updated_at = now()
     WHERE id = $1 AND student_id IS NULL AND NOT EXISTS (SELECT 1 FROM sales_leads x WHERE x.student_id = $2)
     RETURNING assignee_id AS "assigneeId", first_name AS "firstName", last_name AS "lastName"`,
    [leadId, studentId, actorId],
  );
  if (!lead) return;
  if (lead.assigneeId) {
    await db.query(
      `INSERT INTO user_notifications (user_id, kind, title, body) VALUES ($1, 'sales', $2, $3)`,
      [lead.assigneeId, 'Leadingiz o‘quvchi bo‘ldi', `${studentName} markazda ro‘yxatdan o‘tdi (lead #${leadId}). Birinchi oylik to‘lovi to‘liq qilinganda KPI yoziladi.`],
    );
  }
  // O'quvchi allaqachon to'lagan bo'lishi mumkin (qo'lda bog'lash holati).
  await settleLeadKpi(db, studentId);
}

/**
 * Lead bog'langan o'quvchi birinchi oylik to'lovni (guruhlar ichida eng kichik birinchi oy narxi) to'liq qilsa,
 * leadga biriktirilgan sotuvchiga `sales_enrolled` KPI'si yoziladi. To'lov yoki guruhga qo'shishdan keyin chaqiriladi;
 * takror chaqirish xavfsiz (KPI bir lead uchun bir marta yoziladi).
 */
export async function settleLeadKpi(db: Db, studentId: string): Promise<boolean> {
  const [lead] = await db.query(
    `SELECT l.id, l.assignee_id AS "assigneeId", l.partner_id AS "partnerId", si.full_name AS "studentName"
       FROM sales_leads l JOIN student_intakes si ON si.id = l.student_id
      WHERE l.student_id = $1 AND (l.assignee_id IS NOT NULL OR l.partner_id IS NOT NULL) LIMIT 1`,
    [studentId],
  );
  if (!lead) return false;
  const fees: Array<{ fee: number | null }> = await db.query(
    `SELECT COALESCE(m.first_month_fee, m.monthly_fee_override, g.monthly_fee)::float8 AS fee
       FROM group_members m JOIN groups g ON g.id = m.group_id WHERE m.student_id = $1`,
    [studentId],
  );
  const [{ paid }] = await db.query(`SELECT COALESCE(SUM(amount), 0)::float8 AS paid FROM payments WHERE student_id = $1`, [studentId]);
  // Sotuvchi KPI'si birinchi haqiqiy to'lovda (oz bo'lsa ham); hamkor mukofoti birinchi oy to'liq to'langanda.
  if (!firstPaymentMade(Number(paid))) return false;
  const firstMonthDone = firstMonthPaid(Number(paid), firstMonthRequired(fees.map((row) => row.fee)));
  if (lead.assigneeId) {
    await awardKpi(db, {
      userId: lead.assigneeId, ruleKey: lead.partnerId ? 'sales_enrolled_partner' : 'sales_enrolled', refType: 'lead', refId: lead.id,
      label: `${lead.partnerId ? 'Hamkor lidi' : 'Sotuv'}: ${lead.studentName}`,
    });
  }
  if (lead.partnerId && firstMonthDone) await rewardPartner(db, { id: lead.id, partnerId: lead.partnerId, studentId, studentName: lead.studentName });
  return true;
}

/** Hamkor hamyoniga bir lid uchun bir marta mukofot yoziladi (lead_id UNIQUE). */
async function rewardPartner(db: Db, lead: { id: number; partnerId: number; studentId: string; studentName: string }): Promise<void> {
  const [settings] = await db.query(`SELECT partner_reward::float8 AS reward FROM sales_settings WHERE id = 1`);
  // Telefonlar oxirgi 9 raqam bo'yicha solishtiriladi: hamkor o'z farzandini o'zi chaqirgan bo'lsa mukofot yozilmaydi.
  const [partner] = await db.query(
    `SELECT p.id, p.student_id AS "studentId", p.user_id AS "userId", p.reward_amount AS "rewardAmount",
            array_remove(ARRAY[p.phone_digits, right(regexp_replace(coalesce(u.phone, ''), '\\D', '', 'g'), 9),
              right(regexp_replace(coalesce(si.phone1, ''), '\\D', '', 'g'), 9), right(regexp_replace(coalesce(si.phone2, ''), '\\D', '', 'g'), 9)], '') AS phones
       FROM sales_partners p LEFT JOIN users u ON u.id = p.user_id LEFT JOIN student_intakes si ON si.id = p.student_id
      WHERE p.id = $1`,
    [lead.partnerId],
  );
  const [leadRow] = await db.query(
    `SELECT l.assignee_id AS "assigneeId",
            array_remove(ARRAY[l.phone_digits, coalesce(l.extra_phone_digits, ''),
              right(regexp_replace(coalesce(si.phone1, ''), '\\D', '', 'g'), 9), right(regexp_replace(coalesce(si.phone2, ''), '\\D', '', 'g'), 9),
              right(regexp_replace(coalesce(si.father_phone, ''), '\\D', '', 'g'), 9), right(regexp_replace(coalesce(si.mother_phone, ''), '\\D', '', 'g'), 9)], '') AS phones
       FROM sales_leads l LEFT JOIN student_intakes si ON si.id = l.student_id WHERE l.id = $1`,
    [lead.id],
  );
  const amount = partnerRewardFor(
    { partnerId: lead.partnerId, studentId: lead.studentId, phones: leadRow?.phones ?? [], assigneeId: leadRow?.assigneeId ?? null },
    partner ?? null, effectiveReward(partner?.rewardAmount, Number(settings?.reward ?? 0)),
  );
  if (amount <= 0) return;
  const inserted = await db.query(
    `INSERT INTO sales_partner_rewards (partner_id, lead_id, amount) VALUES ($1, $2, $3) ON CONFLICT (lead_id) DO NOTHING RETURNING id`,
    [lead.partnerId, lead.id, amount],
  );
  if (inserted.length) {
    await notifyPartnerTelegram(db, lead.partnerId,
      `🎉 <b>${lead.studentName}</b> sizning havolangiz orqali keldi va birinchi oyni töladi.\nHamyoningizga <b>${formatSum(amount)}</b> yozildi.`);
  }
  if (inserted.length && partner.userId) {
    await db.query(
      `INSERT INTO user_notifications (user_id, kind, title, body) VALUES ($1, 'sales', 'Hamkorlik mukofoti', $2)`,
      [partner.userId, `${lead.studentName} sizning havolangiz orqali keldi va birinchi oyni töladi. Hamyoningizga ${amount.toLocaleString('ru-RU')} söm yozildi.`],
    );
  }
}

/** Saytdagi "ariza qoldirish" formasidan kelgan ariza sotuv bo'limida lead bo'ladi (tug'ilgan sanasiz) va sotuvchilarga xabar boradi. */
export async function createLeadFromApplication(db: Db, application: { fullName: string; phone: string; course: string }): Promise<void> {
  const digits = phoneKey(application.phone);
  if (digits.length !== 9) return;
  const [first, ...rest] = cleanName(application.fullName, 160).split(' ');
  // Lid umumiy bazaga tushadi: hech kimga biriktirilmaydi, kim tezroq ishlasa o'shaniki.
  const sellers: { id: number }[] = await db.query(`SELECT id FROM users WHERE role = 'sales' AND is_active`);
  await db.query(
    `INSERT INTO sales_leads (source, first_name, last_name, phone, phone_digits, course)
     VALUES ('site', $1, $2, $3, $4, $5)`,
    [first.slice(0, 80), rest.join(' ').slice(0, 80), cleanName(application.phone, 30), digits, cleanName(application.course, 150) || null],
  );
  const ids: number[] = sellers.map((row) => row.id);
  if (ids.length === 0) return;
  await db.query(
    `INSERT INTO user_notifications (user_id, kind, title, body) SELECT unnest($1::int[]), 'sales', 'Yangi lead', $2`,
    [ids, `Saytdan ariza keldi: ${cleanName(application.fullName, 80)}`],
  );
}

@Injectable()
export class SalesService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(SalesService.name);
  private timer: NodeJS.Timeout | null = null;

  constructor(private readonly dataSource: DataSource) {}

  onModuleInit() {
    if (process.env.NODE_ENV === 'test') return;
    const run = () => {
      void this.sweepMissedCalls().catch((error) => this.logger.warn(`Ötkazib yuborilgan qöng'iroqlar: ${error instanceof Error ? error.message : error}`));
      void this.releaseExpiredLocks().catch((error) => this.logger.warn(`Lidlarni bazaga qaytarish: ${error instanceof Error ? error.message : error}`));
    };
    this.timer = setInterval(run, MISSED_SWEEP_MS);
    this.timer.unref();
    run();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  /** Belgilangan vaqtda qo'ng'iroq qilinmagan lidlar "Kelishildi, gaplashilmadi"ga o'tadi; jarima sozlangan bo'lsa sotuvchidan ayriladi. */
  async sweepMissedCalls(now = new Date()): Promise<number> {
    const [settings] = await this.dataSource.query(`SELECT missed_grace_min AS "graceMin", missed_fine AS "fine" FROM sales_settings WHERE id = 1`);
    const graceMin = Number(settings?.graceMin ?? 60);
    const fine = Number(settings?.fine ?? 0);
    // Jarima qayta qo'ng'iroqni va'da qilgan sotuvchiga (umumiy bazadagi lidda egasi bo'lmaydi).
    const rows: { id: number; status: string; callbackAt: Date | null; missedFor: Date | null; assigneeId: number | null; name: string }[] = await this.dataSource.query(
      `SELECT id, status, callback_at AS "callbackAt", missed_for AS "missedFor", coalesce(callback_by, assignee_id) AS "assigneeId", trim(first_name || ' ' || last_name) AS name
         FROM sales_leads WHERE status IN ('callback', 'interested', 'no_answer') AND callback_at IS NOT NULL
          AND callback_at < $1::timestamptz - make_interval(mins => $2)`,
      [now.toISOString(), graceMin],
    );
    let count = 0;
    for (const lead of rows.filter((row) => isMissedCall(row, now, graceMin))) {
      await this.dataSource.transaction(async (db) => {
        // Shartlar UPDATE ichida qayta tekshiriladi: tanlangandan keyin sotuvchi vaqtni ko'chirgan bo'lsa, jarima yozilmaydi.
        const [updated] = await updateReturning<{ id: number; at: string; callbackAt: Date }>(db,
          `UPDATE sales_leads SET status = 'missed', missed_for = callback_at, updated_at = now()
            WHERE id = $1 AND status IN ('callback', 'interested', 'no_answer') AND callback_at IS NOT NULL
              AND missed_for IS DISTINCT FROM callback_at AND callback_at < $2::timestamptz - make_interval(mins => $3)
            RETURNING id, callback_at AS "callbackAt", (extract(epoch FROM callback_at) * 1000000)::bigint::text AS "at"`,
          [lead.id, now.toISOString(), graceMin]);
        if (!updated) return;
        count += 1;
        if (!lead.assigneeId) return;
        const when = new Date(updated.callbackAt).toLocaleString('ru-RU', { timeZone: 'Asia/Tashkent', dateStyle: 'short', timeStyle: 'short' });
        if (fine > 0) {
          await recordKpi(db, { userId: lead.assigneeId, ruleKey: 'penalty', amount: -fine, refType: 'sales_missed', refId: `${lead.id}:${updated.at}`, label: `Qöng‘iroq ötkazib yuborildi: ${lead.name} (${when})` });
        }
        await db.query(`INSERT INTO user_notifications (user_id, kind, title, body) VALUES ($1, 'sales', $2, $3)`,
          [lead.assigneeId, 'Qöng‘iroq ötkazib yuborildi', `${lead.name} bilan ${when} da kelişilgan qöng‘iroq qilinmadi.${fine > 0 ? ` Jarima: ${fine.toLocaleString('ru-RU')} söm.` : ''}`]);
      });
    }
    return count;
  }

  /**
   * Uchrashuv belgilanganiga 10 kun bo'lib, o'quvchi markazda ro'yxatdan o'tmagan lidlar umumiy bazaga qaytadi
   * (boshqa sotuvchi ham urinib ko'rishi uchun). Qo'lda kiritilgan lid ham qaytadi: 10 kunda kelmadi.
   */
  async releaseExpiredLocks(now = new Date()): Promise<number> {
    const rows: { id: number; assigneeId: number | null; lockedAt: Date; name: string }[] = await this.dataSource.query(
      `SELECT id, assignee_id AS "assigneeId", locked_at AS "lockedAt", trim(first_name || ' ' || last_name) AS name
         FROM sales_leads WHERE locked_at IS NOT NULL AND student_id IS NULL AND locked_at <= $1::timestamptz - make_interval(days => $2)`,
      [now.toISOString(), LOCK_DAYS],
    );
    let count = 0;
    for (const lead of rows.filter((row) => lockExpired(new Date(row.lockedAt), now))) {
      await this.dataSource.transaction(async (db) => {
        const [updated] = await updateReturning<{ id: number }>(db,
          `UPDATE sales_leads SET assignee_id = NULL, locked_at = NULL, status = 'interested', callback_at = NULL, callback_by = NULL, updated_at = now()
            WHERE id = $1 AND student_id IS NULL AND locked_at <= $2::timestamptz - make_interval(days => $3) RETURNING id`, [lead.id, now.toISOString(), LOCK_DAYS]);
        if (!updated) return;
        count += 1;
        await db.query(`INSERT INTO sales_calls (lead_id, user_id, result, note) VALUES ($1, NULL, 'released', $2)`,
          [lead.id, `${LOCK_DAYS} kun ichida markazga kelmadi: umumiy bazaga qaytdi.`]);
        if (lead.assigneeId) {
          await db.query(`INSERT INTO user_notifications (user_id, kind, title, body) VALUES ($1, 'sales', 'Lid bazaga qaytdi', $2)`,
            [lead.assigneeId, `${lead.name} ${LOCK_DAYS} kun ichida markazga kelmadi. Lid umumiy bazaga qaytdi, endi boşqa sotuvçi ham qöng‘iroq qila oladi.`]);
        }
      });
    }
    return count;
  }

  /** Saytdagi va reklama havolasidagi forma: har farzand alohida lead, bitta oila raqami bilan. */
  createPublic(input: PublicLeadInput) {
    return this.createLeads(input, { source: null, assigneeId: null });
  }

  /**
   * Hamkor ilovasidan: lid shu hamkorniki bo'lib tushadi. Tug'ilgan sana majburiy, chunki o'quvchi markazga
   * o'zi kelib qolsa, anketa shu sana va ism bo'yicha lidga ulanadi (mukofot hamkorga qoladi).
   */
  /** Hamkor botidagi anketa: o'quvchi, telefoni, fani va qaysi filialga qachon kelmoqchi (izohga yoziladi, sotuvchi ko'radi). */
  async createPartnerLead(partnerSlug: string, input: PublicLeadInput & { filialId: number; month: string }) {
    const [filial] = await this.dataSource.query(`SELECT name FROM filials WHERE id = $1 AND is_active`, [input.filialId]);
    if (!filial) throw new BadRequestException('Filialni tanlang.');
    const months = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];
    const [y, m] = input.month.split('-').map(Number);
    const wish = `Kelmoqçi: ${filial.name} filiali, ${y}-yil ${months[m - 1]}`;
    const note = [wish, cleanName(input.note, 900)].filter(Boolean).join('. ');
    return this.createLeads({ ...input, note, campaign: undefined, partner: partnerSlug }, { source: null, assigneeId: null });
  }

  private async createLeads(input: PublicLeadInput, opts: { source: 'manual' | null; assigneeId: number | null }) {
    const phone = cleanName(input.phone, 30);
    const digits = phoneKey(phone);
    if (digits.length !== 9) throw new BadRequestException('Telefon raqamini to‘g‘ri kiriting.');
    const extraPhone = cleanName(input.extraPhone, 30);
    const extraDigits = extraPhone ? phoneKey(extraPhone) : '';
    if (extraPhone && extraDigits.length !== 9) throw new BadRequestException('Qo‘shimcha telefon raqamini to‘g‘ri kiriting.');
    const children = (input.children ?? []).slice(0, 5);
    if (children.length === 0) throw new BadRequestException('Kamida bitta o‘quvchi ismini yozing.');
    const rows = children.map((child) => {
      const firstName = cleanName(child.firstName);
      if (firstName.length < 2) throw new BadRequestException('O‘quvchi ismini yozing.');
      return { firstName, lastName: cleanName(child.lastName), birthDate: validBirthDate(child.birthDate), course: cleanName(child.course, 150) || null };
    });
    let campaignId: number | null = null;
    if (input.campaign) {
      const [campaign] = await this.dataSource.query(`SELECT id FROM sales_campaigns WHERE slug = $1 AND is_active`, [input.campaign.trim().toLowerCase().slice(0, 40)]);
      campaignId = campaign?.id ?? null;
    }
    let partnerId: number | null = null;
    if (input.partner) {
      const [partner] = await this.dataSource.query(`SELECT id FROM sales_partners WHERE slug = $1 AND is_active`, [input.partner.trim().toLowerCase().slice(0, 40)]);
      partnerId = partner?.id ?? null;
    }
    // Saytdan va havoladan kelgan lid umumiy bazaga (egasiz); qo'lda kiritilgani kiritgan sotuvchiniki.
    const assigneeId = opts.assigneeId;
    return this.dataSource.transaction(async (db) => {
      const ids: number[] = [];
      for (const row of rows) {
        const [lead] = await db.query(
          `INSERT INTO sales_leads (source, campaign_id, first_name, last_name, birth_date, phone, phone_digits, parent_name, course, note, assignee_id, extra_phone, extra_phone_digits, partner_id)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14) RETURNING id`,
          [opts.source ?? (campaignId ? 'campaign' : 'site'), campaignId, row.firstName, row.lastName, row.birthDate, phone, digits,
            cleanName(input.parentName, 120) || null, row.course, cleanName(input.note, 1000) || null, assigneeId, extraPhone || null, extraDigits || null, partnerId],
        );
        ids.push(lead.id);
      }
      if (ids.length > 1) await db.query(`UPDATE sales_leads SET family_id = $1 WHERE id = ANY($2::int[])`, [ids[0], ids]);
      if (!opts.source) await this.notifySales(db, ids.length);
      return { ok: true, count: ids.length };
    });
  }

  /** Sotuv markaziy bo'lim: hamma sotuvchiga (filialdan qat'i nazar) xabar boradi. */
  private async notifySales(db: Db, count: number) {
    const ids = (await db.query(`SELECT id FROM users WHERE role = 'sales' AND is_active`)).map((row: { id: number }) => row.id);
    if (ids.length === 0) return;
    await db.query(
      `INSERT INTO user_notifications (user_id, kind, title, body) SELECT unnest($1::int[]), 'sales', 'Yangi lead', $2`,
      [ids, count > 1 ? `Saytdan ${count} ta farzand uchun ariza keldi.` : 'Saytdan yangi ariza keldi.'],
    );
  }

  async list(actor: Actor, filter: { status?: string; mine?: boolean; pool?: boolean; q?: string; due?: boolean; partner?: boolean }) {
    const where: string[] = [];
    const params: unknown[] = [];
    // Sotuvchi umumiy bazani va o'z lidlarini ko'radi; boshqa sotuvchiga qulflangan lid unga ko'rinmaydi.
    if (actor.role === 'sales') { params.push(actor.sub); where.push(`(l.assignee_id IS NULL OR l.assignee_id = $${params.length})`); }
    if (filter.pool) where.push(`l.assignee_id IS NULL AND l.student_id IS NULL`);
    if (filter.status && (LEAD_STATUSES as readonly string[]).includes(filter.status)) { params.push(filter.status); where.push(`l.status = $${params.length}`); }
    if (filter.mine) { params.push(actor.sub); where.push(`l.assignee_id = $${params.length}`); }
    if (filter.partner !== undefined) where.push(filter.partner ? 'l.partner_id IS NOT NULL' : 'l.partner_id IS NULL');
    if (filter.due) where.push(`l.status IN ('callback', 'no_answer', 'interested', 'missed') AND l.callback_at IS NOT NULL AND l.callback_at < date_trunc('day', now() AT TIME ZONE 'Asia/Tashkent') + interval '1 day'`);
    const q = (filter.q ?? '').trim();
    if (q) {
      params.push(likeTerm(q));
      const digits = q.replace(/\D/g, '');
      where.push(`(tt_fold(l.first_name || ' ' || l.last_name || ' ' || coalesce(l.parent_name, '')) LIKE $${params.length}
        OR tt_fold(coalesce(l.course, '')) LIKE $${params.length}${digits.length >= 3 ? ` OR l.phone_digits LIKE $${params.push(`%${digits.slice(-9)}%`)}` : ''})`);
    }
    const items = await this.dataSource.query(
      `${LEAD_SELECT} ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY
         CASE WHEN l.status = 'new' THEN 0 WHEN l.callback_at IS NOT NULL AND l.status NOT IN ('enrolled', 'rejected') THEN 1 ELSE 2 END,
         CASE WHEN l.status NOT IN ('enrolled', 'rejected') THEN l.callback_at END NULLS LAST, l.id DESC
       LIMIT 500`,
      params,
    );
    const [stats] = await this.dataSource.query(
      `SELECT count(*) FILTER (WHERE status = 'new')::int AS "new",
              count(*) FILTER (WHERE assignee_id IS NULL AND student_id IS NULL AND status NOT IN ('rejected', 'enrolled'))::int AS "pool",
              count(*) FILTER (WHERE assignee_id = $1 AND student_id IS NULL)::int AS "mine",
              count(*) FILTER (WHERE status IN ('callback', 'no_answer', 'interested', 'missed') AND callback_at < date_trunc('day', now() AT TIME ZONE 'Asia/Tashkent') + interval '1 day')::int AS "due",
              count(*) FILTER (WHERE created_at >= m.start)::int AS "monthLeads",
              count(*) FILTER (WHERE matched_at >= m.start)::int AS "monthEnrolled",
              count(*) FILTER (WHERE matched_at >= m.start AND assignee_id = $1)::int AS "myMonthEnrolled"
       FROM sales_leads, (SELECT date_trunc('month', now() AT TIME ZONE 'Asia/Tashkent') AT TIME ZONE 'Asia/Tashkent' AS start) m
       GROUP BY m.start`,
      [actor.sub],
    );
    const [kpi] = await this.dataSource.query(
      `SELECT coalesce(sum(amount), 0)::int AS amount FROM kpi_entries
       WHERE user_id = $1 AND rule_key IN ('sales_enrolled', 'sales_enrolled_partner') AND period = to_char(now() AT TIME ZONE 'Asia/Tashkent', 'YYYY-MM')`,
      [actor.sub],
    );
    const [rule] = await this.dataSource.query(`SELECT amount, active FROM kpi_rules WHERE key = 'sales_enrolled'`);
    return { items, stats: { ...stats, myMonthKpi: kpi.amount }, funnel: await this.monthFunnel(), kpiRule: rule ?? null, canLink: LINK_ROLES.includes(actor.role) };
  }

  /** Shu oy kelgan arizalar voronkasi: ariza → keldi → birinchi oyni to'ladi / to'lamay ketdi. */
  async monthFunnel() {
    const rows: Array<{ status: string; visitedAt: unknown; studentId: unknown; paid: number; fees: Array<number | null> | null; departed: boolean; inGroup: boolean }> = await this.dataSource.query(
      `SELECT l.status, l.visited_at AS "visitedAt", l.student_id AS "studentId",
              coalesce((SELECT sum(p.amount) FROM payments p WHERE p.student_id = l.student_id), 0)::float8 AS paid,
              (SELECT array_agg(f.fee) FROM (
                 SELECT COALESCE(m.first_month_fee, m.monthly_fee_override, g.monthly_fee)::float8 AS fee
                   FROM group_members m JOIN groups g ON g.id = m.group_id WHERE m.student_id = l.student_id
                 UNION ALL
                 -- guruhdan chiqib ketgan bo'lsa ham to'lagani hisoblansin: chiqqan guruh narxi
                 SELECT g.monthly_fee::float8 FROM group_departures d JOIN groups g ON g.id = d.group_id WHERE d.student_id = l.student_id
               ) f) AS fees,
              EXISTS (SELECT 1 FROM group_departures d WHERE d.student_id = l.student_id) AS departed,
              EXISTS (SELECT 1 FROM group_members m WHERE m.student_id = l.student_id) AS "inGroup"
       FROM sales_leads l
       WHERE l.created_at >= date_trunc('month', now() AT TIME ZONE 'Asia/Tashkent') AT TIME ZONE 'Asia/Tashkent'`,
    );
    return funnelCounts(rows.map((row) => ({
      status: row.status, visitedAt: row.visitedAt, studentId: row.studentId,
      firstPaid: firstPaymentMade(Number(row.paid)),
      leftEarly: row.departed && !row.inGroup,
    })));
  }

  async detail(id: number, actor: Actor) {
    const [lead] = await this.dataSource.query(`${LEAD_SELECT} WHERE l.id = $1`, [id]);
    if (!lead) throw new NotFoundException('Lead topilmadi.');
    if (!canWorkOn(lead, actor)) throw new ForbiddenException('Bu lid boşqa sotuvçiga biriktirilgan.');
    const calls = await this.dataSource.query(
      `SELECT c.id, c.result, c.note, c.callback_at AS "callbackAt", c.at, u.full_name AS "userName"
       FROM sales_calls c LEFT JOIN users u ON u.id = c.user_id WHERE c.lead_id = $1 ORDER BY c.at DESC`,
      [id],
    );
    const family = lead.familyId
      ? await this.dataSource.query(`SELECT id, trim(first_name || ' ' || last_name) AS name, birth_date::text AS "birthDate", status FROM sales_leads WHERE family_id = $1 AND id <> $2 ORDER BY id`, [lead.familyId, id])
      : [];
    const sameBirth = lead.birthDate
      ? await this.dataSource.query(
        `SELECT id, trim(first_name || ' ' || last_name) AS name, phone, status, created_at AS "createdAt",
                (family_id IS NOT NULL AND family_id = $3) AS twin
         FROM sales_leads WHERE birth_date = $1::date AND id <> $2 ORDER BY id`,
        [lead.birthDate, id, lead.familyId],
      )
      : [];
    return { lead, calls, family, sameBirth };
  }

  /**
   * Qo'ng'iroq natijasi. Lid umumiy bazada qoladi; faqat "Uchrashuv belgilandi" bo'lsa qo'ng'iroq qilgan sotuvchiga qulflanadi
   * (boshqalar ko'rmaydi) va kelishilgan filial menejerlariga xabar boradi. Rad etsa yoki uchrashuv bekor bo'lsa umumiy bazaga qaytadi.
   */
  async addCall(id: number, actor: Actor, input: { result: CallResult; note?: string; callbackAt?: string; filialId?: number }) {
    const note = cleanName(input.note, 2000);
    if (input.result === 'note' && !note) throw new BadRequestException('Izoh yozing.');
    const callbackAt = input.callbackAt ? new Date(input.callbackAt) : null;
    if (callbackAt && Number.isNaN(callbackAt.getTime())) throw new BadRequestException('Qayta qo‘ng‘iroq vaqti noto‘g‘ri.');
    if ((input.result === 'callback' || input.result === 'visit_planned') && !callbackAt) {
      throw new BadRequestException(input.result === 'callback' ? 'Qachon qayta qo‘ng‘iroq qilishni belgilang.' : 'Markazga qachon kelishini belgilang.');
    }
    if (input.result === 'visit_planned' && !input.filialId) throw new BadRequestException('Qaysi filialga kelishini tanlang: xabar şu filial menejerlariga boradi.');
    return this.dataSource.transaction(async (db) => {
      const [lead] = await db.query(`SELECT id, status, assignee_id AS "assigneeId", source FROM sales_leads WHERE id = $1 FOR UPDATE`, [id]);
      if (!lead) throw new NotFoundException('Lead topilmadi.');
      if (lead.status === 'enrolled') throw new BadRequestException('Bu lead allaqachon o‘quvchi bo‘lgan.');
      if (!canWorkOn(lead, actor)) throw new ForbiddenException('Bu lid boşqa sotuvçiga biriktirilgan: u uçrashuv belgilagan.');
      if (input.result === 'visit_planned') {
        const [filial] = await db.query(`SELECT id FROM filials WHERE id = $1 AND is_active`, [input.filialId]);
        if (!filial) throw new BadRequestException('Filial topilmadi.');
      }
      await db.query(`INSERT INTO sales_calls (lead_id, user_id, result, note, callback_at) VALUES ($1, $2, $3, $4, $5)`, [id, actor.sub, input.result, note || null, callbackAt]);
      if (input.result === 'note') {
        await db.query(`UPDATE sales_leads SET status = CASE WHEN status = 'new' THEN 'no_answer' ELSE status END, last_call_at = now(), last_call_by = $2, updated_at = now() WHERE id = $1`, [id, actor.sub]);
        return { ok: true };
      }
      const status = input.result;
      const visit = status === 'visit_planned';
      // Egasi: uchrashuvda — qo'ng'iroq qilgan sotuvchi; qo'lda kiritilgan lid (rad etilmaguncha) — kiritgan sotuvchi; qolganda — umumiy baza.
      const owner = visit ? (actor.role === 'sales' ? actor.sub : lead.assigneeId) : lead.source === 'manual' && status !== 'rejected' ? lead.assigneeId : null;
      await db.query(
        `UPDATE sales_leads SET status = $2::text, callback_at = $3, callback_by = CASE WHEN $3::timestamptz IS NULL THEN NULL ELSE $4::int END,
                assignee_id = $5::int, locked_at = CASE WHEN $6::boolean THEN now() ELSE NULL END,
                visit_filial_id = CASE WHEN $6::boolean THEN $7::int ELSE visit_filial_id END,
                last_call_at = now(), last_call_by = $4, updated_at = now()
         WHERE id = $1`,
        [id, status, status === 'rejected' ? null : callbackAt, actor.sub, owner, visit, input.filialId ?? null],
      );
      if (visit) {
        const [info] = await db.query(`SELECT trim(first_name || ' ' || last_name) AS name, phone, course FROM sales_leads WHERE id = $1`, [id]);
        const when = callbackAt!.toLocaleString('ru-RU', { timeZone: 'Asia/Tashkent', dateStyle: 'short', timeStyle: 'short' });
        await db.query(
          `INSERT INTO user_notifications (user_id, kind, title, body)
           SELECT id, 'sales', 'Sotuvdan odam keladi', $1 FROM users WHERE role = 'manager' AND is_active AND filial_id = $2`,
          [`${info.name} (${info.phone}${info.course ? `, ${info.course}` : ''}) ${when} da markazga keladi. Kelganda qabulda ro‘yxatdan o‘tkazing (lead #${id}).`, input.filialId],
        );
      }
      return { ok: true };
    });
  }

  /** Menejer faqat o'z filialidagi mijozlarni ko'radi; superadmin va bosh menejer hammasini. */
  private async visitFilial(actor: Actor): Promise<number | null> {
    if (actor.role !== 'manager') return null;
    const [user] = await this.dataSource.query(`SELECT filial_id AS "filialId" FROM users WHERE id = $1`, [actor.sub]);
    return user?.filialId ?? null;
  }

  /** Qabul: sotuv markazga kelishini kelishgan, hali anketasi to'ldirilmagan mijozlar (kelmaganlar birinchi, vaqt bo'yicha). */
  async expectedVisits(actor: Actor) {
    const filialId = await this.visitFilial(actor);
    return this.dataSource.query(
      `SELECT l.id, trim(l.first_name || ' ' || l.last_name) AS name, l.phone, l.course, l.parent_name AS "parentName",
              l.birth_date::text AS "birthDate", l.callback_at AS "visitAt", l.visited_at AS "arrivedAt",
              vf.name AS "filialName", au.full_name AS "assigneeName"
         FROM sales_leads l
         LEFT JOIN filials vf ON vf.id = l.visit_filial_id
         LEFT JOIN users au ON au.id = l.assignee_id
        WHERE l.status = 'visit_planned' AND l.student_id IS NULL AND ($1::int IS NULL OR l.visit_filial_id = $1)
        ORDER BY (l.visited_at IS NOT NULL), l.callback_at NULLS LAST, l.id
        LIMIT 200`,
      [filialId],
    );
  }

  /** Mijoz markazga keldi: menejer belgilaydi, uchrashuvni belgilagan sotuvchiga xabar ketadi. Anketa keyin to'ldiriladi. */
  async markArrived(id: number, actor: Actor) {
    const filialId = await this.visitFilial(actor);
    const rows = await updateReturning<{ assigneeId: number | null; name: string }>(
      this.dataSource,
      `UPDATE sales_leads SET visited_at = now(), updated_at = now()
        WHERE id = $1 AND status = 'visit_planned' AND student_id IS NULL AND visited_at IS NULL AND ($2::int IS NULL OR visit_filial_id = $2)
        RETURNING assignee_id AS "assigneeId", trim(first_name || ' ' || last_name) AS name`,
      [id, filialId],
    );
    const lead = rows[0];
    if (!lead) {
      const [exists] = await this.dataSource.query(
        `SELECT 1 FROM sales_leads WHERE id = $1 AND status = 'visit_planned' AND student_id IS NULL AND ($2::int IS NULL OR visit_filial_id = $2)`, [id, filialId]);
      if (!exists) throw new NotFoundException('Mijoz topilmadi yoki allaqachon ro‘yxatdan o‘tgan.');
      return { ok: true, already: true };
    }
    if (lead.assigneeId) {
      await this.dataSource.query(
        `INSERT INTO user_notifications (user_id, kind, title, body) VALUES ($1, 'sales', $2, $3)`,
        [lead.assigneeId, 'Mijoz markazga keldi', `${lead.name} markazga keldi (lead #${id}). Menejer qabulda anketasini to‘ldiradi.`],
      );
    }
    return { ok: true, already: false };
  }

  /** Anketani oldindan to'ldirish uchun: kelgan mijozning ma'lumotlari. */
  async visitPrefill(id: number, actor: Actor) {
    const filialId = await this.visitFilial(actor);
    const [row] = await this.dataSource.query(
      `SELECT trim(first_name || ' ' || last_name) AS "fullName", phone, extra_phone AS "extraPhone", birth_date::text AS "birthDate", parent_name AS "parentName", course
         FROM sales_leads WHERE id = $1 AND status = 'visit_planned' AND student_id IS NULL AND ($2::int IS NULL OR visit_filial_id = $2)`,
      [id, filialId],
    );
    if (!row) throw new NotFoundException('Mijoz topilmadi yoki allaqachon ro‘yxatdan o‘tgan.');
    return row;
  }

  /** Superadmin leadni boshqa sotuvchiga o'tkazadi. */
  async assign(id: number, assigneeId: number | null) {
    if (assigneeId) {
      const [user] = await this.dataSource.query(`SELECT id FROM users WHERE id = $1 AND role = 'sales' AND is_active`, [assigneeId]);
      if (!user) throw new BadRequestException('Sotuvchi topilmadi.');
    }
    const [row] = await updateReturning(this.dataSource,
      `UPDATE sales_leads SET assignee_id = $2, locked_at = CASE WHEN $2::int IS NULL THEN NULL ELSE now() END, updated_at = now()
        WHERE id = $1 AND student_id IS NULL RETURNING id`, [id, assigneeId]);
    if (!row) throw new BadRequestException('Lead topilmadi yoki allaqachon o‘quvchi bo‘lgan.');
    return { ok: true };
  }

  /** Telefon orqali kelgan arizani sotuvchi o'zi kiritadi (o'ziga biriktiriladi). */
  createManual(actor: Actor, input: PublicLeadInput) {
    return this.createLeads({ ...input, campaign: undefined, partner: undefined }, { source: 'manual', assigneeId: actor.role === 'sales' ? actor.sub : null });
  }

  staff() {
    return this.dataSource.query(`SELECT id, full_name AS "fullName" FROM users WHERE role = 'sales' AND is_active ORDER BY full_name`);
  }

  /** Aniq topilmagan holatda: tug'ilgan sanasi bir xil, hali bog'lanmagan o'quvchilar. */
  async candidates(id: number, actor: Actor) {
    if (!LINK_ROLES.includes(actor.role)) throw new ForbiddenException();
    const [lead] = await this.dataSource.query(`SELECT birth_date::text AS "birthDate" FROM sales_leads WHERE id = $1`, [id]);
    if (!lead?.birthDate) return [];
    return this.dataSource.query(
      `SELECT si.id, si.full_name AS "fullName", si.phone1 AS phone, si.created_at AS "createdAt", f.name AS "filialName"
       FROM student_intakes si LEFT JOIN filials f ON f.id = si.filial_id
       WHERE si.birth_date = $1 AND NOT EXISTS (SELECT 1 FROM sales_leads l WHERE l.student_id = si.id)
       ORDER BY si.created_at DESC LIMIT 20`,
      [lead.birthDate],
    );
  }

  async link(id: number, studentId: string, actor: Actor) {
    if (!LINK_ROLES.includes(actor.role)) throw new ForbiddenException('Leadni faqat menejer yoki superadmin bog‘laydi.');
    const [intake] = await this.dataSource.query(`SELECT id, full_name AS "fullName" FROM student_intakes WHERE id = $1`, [studentId]);
    if (!intake) throw new NotFoundException('O‘quvchi topilmadi.');
    const [taken] = await this.dataSource.query(`SELECT id FROM sales_leads WHERE student_id = $1`, [studentId]);
    if (taken) throw new BadRequestException(`Bu o‘quvchi allaqachon lead #${taken.id} ga bog‘langan.`);
    await this.dataSource.transaction((db) => linkLead(db, id, intake.id, intake.fullName, actor.sub));
    const [lead] = await this.dataSource.query(`SELECT student_id FROM sales_leads WHERE id = $1`, [id]);
    if (lead?.student_id !== studentId) throw new BadRequestException('Lead allaqachon boshqa o‘quvchiga bog‘langan.');
    return { ok: true };
  }

  /** Davr bo'yicha sotuv hisoboti (sana Toshkent vaqti; standart: shu oy). Lid shu davrda kelganlar bo'yicha sanaladi. */
  async overview(fromRaw?: string, toRaw?: string) {
    const iso = /^\d{4}-\d{2}-\d{2}$/;
    const today = new Date(Date.now() + 5 * 3600_000).toISOString().slice(0, 10);
    const from = fromRaw && iso.test(fromRaw) ? fromRaw : `${today.slice(0, 8)}01`;
    const to = toRaw && iso.test(toRaw) ? toRaw : today;
    if (from > to) throw new BadRequestException('Davr noto‘g‘ri: boşlanişi tugaşidan keyin.');
    const base = `
      WITH lead AS (
        SELECT l.*, (l.created_at AT TIME ZONE 'Asia/Tashkent')::date AS day,
               coalesce(si.filial_id, l.visit_filial_id) AS fid,
               l.student_id IS NOT NULL AS came,
               EXISTS (SELECT 1 FROM payments p WHERE p.student_id = l.student_id) AS paid,
               (l.status = 'visit_planned' OR l.student_id IS NOT NULL
                 OR EXISTS (SELECT 1 FROM sales_calls c WHERE c.lead_id = l.id AND c.result = 'visit_planned')) AS planned
        FROM sales_leads l LEFT JOIN student_intakes si ON si.id = l.student_id
        WHERE (l.created_at AT TIME ZONE 'Asia/Tashkent')::date BETWEEN $1::date AND $2::date)`;
    const agg = `count(*)::int AS leads, count(*) FILTER (WHERE planned)::int AS planned, count(*) FILTER (WHERE came)::int AS came, count(*) FILTER (WHERE paid)::int AS paid`;
    const [totals] = await this.dataSource.query(`${base} SELECT ${agg}, count(*) FILTER (WHERE day = $3::date)::int AS today,
        count(*) FILTER (WHERE assignee_id IS NULL AND student_id IS NULL AND status NOT IN ('rejected', 'enrolled'))::int AS pool,
        count(*) FILTER (WHERE status = 'rejected')::int AS rejected FROM lead`, [from, to, today]);
    const byFilial = await this.dataSource.query(`${base} SELECT f.id, coalesce(f.name, 'Filial hali aniq emas') AS name, ${agg}
        FROM lead LEFT JOIN filials f ON f.id = lead.fid GROUP BY f.id, f.name ORDER BY f.id NULLS LAST`, [from, to]);
    const bySeller = await this.dataSource.query(`${base} SELECT u.id, u.full_name AS name, f.name AS "filialName",
          (SELECT count(DISTINCT c.lead_id)::int FROM sales_calls c WHERE c.user_id = u.id AND (c.at AT TIME ZONE 'Asia/Tashkent')::date BETWEEN $1::date AND $2::date) AS called,
          (SELECT count(*)::int FROM sales_calls c WHERE c.user_id = u.id AND c.result = 'visit_planned' AND (c.at AT TIME ZONE 'Asia/Tashkent')::date BETWEEN $1::date AND $2::date) AS planned,
          (SELECT count(*)::int FROM lead WHERE lead.assignee_id = u.id AND lead.came) AS came,
          (SELECT count(*)::int FROM lead WHERE lead.assignee_id = u.id AND lead.paid) AS paid,
          (SELECT count(*)::int FROM sales_leads o WHERE o.assignee_id = u.id AND o.student_id IS NULL AND o.locked_at IS NOT NULL) AS "lockedNow"
        FROM users u LEFT JOIN filials f ON f.id = u.filial_id WHERE u.role = 'sales' AND u.is_active ORDER BY u.full_name`, [from, to]);
    const bySource = await this.dataSource.query(`${base} SELECT CASE WHEN partner_id IS NOT NULL THEN 'partner' ELSE source END AS source, ${agg}
        FROM lead GROUP BY 1 ORDER BY 2 DESC`, [from, to]);
    const byCampaign = await this.dataSource.query(`${base} SELECT c.id, c.name, c.channel, ${agg}
        FROM lead JOIN sales_campaigns c ON c.id = lead.campaign_id GROUP BY c.id, c.name, c.channel ORDER BY count(*) FILTER (WHERE paid) DESC, count(*) DESC`, [from, to]);
    return { from, to, totals, byFilial, bySeller, bySource, byCampaign };
  }

  /** Yoshulli uchun: bugun (yoki avvalroq) qo'ng'iroq qilinishi kerak bo'lgan lidlar, sotuvchi bo'yicha guruhlash klientda. */
  async dueToday() {
    const items = await this.dataSource.query(
      `SELECT l.id, trim(l.first_name || ' ' || l.last_name) AS name, l.phone, l.status, l.callback_at AS "callbackAt",
              l.assignee_id AS "assigneeId", a.full_name AS "assigneeName", l.last_call_at AS "lastCallAt", lc.full_name AS "lastCallByName",
              (SELECT count(*)::int FROM sales_calls sc WHERE sc.lead_id = l.id) AS calls,
              l.callback_at < now() AS overdue
         FROM sales_leads l
         LEFT JOIN users a ON a.id = l.assignee_id
         LEFT JOIN users lc ON lc.id = l.last_call_by
        WHERE l.student_id IS NULL AND l.status IN ('callback', 'no_answer', 'interested', 'missed')
          AND l.callback_at IS NOT NULL AND l.callback_at < date_trunc('day', now() AT TIME ZONE 'Asia/Tashkent') + interval '1 day'
        ORDER BY a.full_name NULLS LAST, l.callback_at
        LIMIT 500`,
    );
    return { items };
  }

  /** Yoshulli sotuvchiga "bugungi qo'ng'iroqlarni qiling" deb eslatadi (bildirishnoma). 30 daqiqada bir martadan ko'p emas. */
  async remindDue(userId: number) {
    const [seller] = await this.dataSource.query(`SELECT id FROM users WHERE id = $1 AND role = 'sales' AND is_active`, [userId]);
    if (!seller) throw new NotFoundException('Sotuvchi topilmadi.');
    const [{ count }] = await this.dataSource.query(
      `SELECT count(*)::int AS count FROM sales_leads
        WHERE assignee_id = $1 AND student_id IS NULL AND status IN ('callback', 'no_answer', 'interested', 'missed')
          AND callback_at IS NOT NULL AND callback_at < date_trunc('day', now() AT TIME ZONE 'Asia/Tashkent') + interval '1 day'`,
      [userId],
    );
    if (!count) throw new BadRequestException('Bu sotuvchida bugun qöng‘iroq qilinadigan lid yöq.');
    const [recent] = await this.dataSource.query(
      `SELECT 1 FROM user_notifications WHERE user_id = $1 AND kind = 'sales_remind' AND created_at > now() - interval '30 minutes' LIMIT 1`,
      [userId],
    );
    if (recent) throw new BadRequestException('Yaqinda eslatilgan: 30 daqiqadan keyin qayta eslating.');
    await this.dataSource.query(
      `INSERT INTO user_notifications (user_id, kind, title, body) VALUES ($1, 'sales_remind', $2, $3)`,
      [userId, 'Bugun qöng‘iroq qiliş kerak', `${count} ta lidga bugun qöng‘iroq qiliş kerak. Yoshulli eslatdi: «Sotuv» bölimidagi «Bugun qöng‘iroq» tugmasini bosing.`],
    );
    return { ok: true, count };
  }

  async campaigns() {
    return this.dataSource.query(
      `SELECT c.id, c.name, c.slug, c.channel, c.course, c.is_active AS "isActive", c.created_at AS "createdAt",
              count(l.id)::int AS leads, count(l.student_id)::int AS enrolled,
              count(l.id) FILTER (WHERE EXISTS (SELECT 1 FROM payments p WHERE p.student_id = l.student_id))::int AS paid,
              u.full_name AS "createdByName"
       FROM sales_campaigns c LEFT JOIN sales_leads l ON l.campaign_id = c.id LEFT JOIN users u ON u.id = c.created_by
       GROUP BY c.id, u.full_name ORDER BY c.is_active DESC, c.id DESC`,
    );
  }

  async createCampaign(actor: Actor, input: { name: string; channel: string; course?: string }) {
    const name = cleanName(input.name, 120);
    if (name.length < 2) throw new BadRequestException('Kampaniya nomini yozing.');
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const slug = makeSlug();
      const rows = await this.dataSource.query(
        `INSERT INTO sales_campaigns (name, slug, channel, course, created_by) VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (slug) DO NOTHING RETURNING id, slug`,
        [name, slug, input.channel, cleanName(input.course, 150) || null, actor.sub],
      );
      if (rows[0]) return rows[0];
    }
    throw new BadRequestException('Havola yaratilmadi, qayta urinib ko‘ring.');
  }

  async setCampaignActive(id: number, isActive: boolean) {
    const [row] = await updateReturning(this.dataSource, `UPDATE sales_campaigns SET is_active = $2 WHERE id = $1 RETURNING id`, [id, isActive]);
    if (!row) throw new NotFoundException('Kampaniya topilmadi.');
    return { ok: true };
  }

  async publicCampaign(slug: string) {
    const [row] = await this.dataSource.query(`SELECT name, course FROM sales_campaigns WHERE slug = $1 AND is_active`, [slug.trim().toLowerCase().slice(0, 40)]);
    return row ?? null;
  }
}
