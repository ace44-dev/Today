import { BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import { awardKpi, recordKpi } from '../kpi/kpi-rules.js';
import { partnerRewardFor } from './partners-logic.js';
import { firstMonthPaid, firstMonthRequired, funnelCounts, isMissedCall, pickAssignee, makeSlug, phoneKey, pickLead } from './sales-logic.js';

const MISSED_SWEEP_MS = 10 * 60_000;

type Actor = { sub: number; role: string };
type Db = DataSource | EntityManager;

export const LEAD_STATUSES = ['new', 'no_answer', 'callback', 'interested', 'visit_planned', 'enrolled', 'rejected', 'missed', 'visited'] as const;
export type LeadStatus = (typeof LEAD_STATUSES)[number];
export const CALL_RESULTS = ['no_answer', 'callback', 'interested', 'visit_planned', 'visited', 'rejected', 'note'] as const;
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
         dup.id AS "sameBirthLeadId", dup.name AS "sameBirthLeadName", dup.same_family AS "sameBirthTwin",
         (SELECT count(*)::int FROM sales_leads o WHERE o.birth_date = l.birth_date AND o.id <> l.id) AS "sameBirthCount"
  FROM sales_leads l
  LEFT JOIN sales_campaigns c ON c.id = l.campaign_id
  LEFT JOIN sales_partners pt ON pt.id = l.partner_id
  LEFT JOIN users a ON a.id = l.assignee_id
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
  if (!birth) return { leadId: null, ambiguous: false };
  const candidates: { id: number; firstName: string; lastName: string; phoneKey: string; extraKey: string | null }[] = await db.query(
    `SELECT id, first_name AS "firstName", last_name AS "lastName", phone_digits AS "phoneKey", extra_phone_digits AS "extraKey"
     FROM sales_leads WHERE birth_date = $1::date AND student_id IS NULL AND created_at > now() - interval '18 months'`,
    [birth],
  );
  const phones = [intake.phone1, intake.phone2, intake.fatherPhone, intake.motherPhone].filter((p): p is string => Boolean(p));
  const picked = pickLead(candidates, { fullName: intake.fullName, phones });
  if (picked.leadId) await linkLead(db, picked.leadId, intake.id, intake.fullName, actorId);
  return picked;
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
  if (!firstMonthPaid(Number(paid), firstMonthRequired(fees.map((row) => row.fee)))) return false;
  if (lead.assigneeId) {
    await awardKpi(db, {
      userId: lead.assigneeId, ruleKey: lead.partnerId ? 'sales_enrolled_partner' : 'sales_enrolled', refType: 'lead', refId: lead.id,
      label: `${lead.partnerId ? 'Hamkor lidi' : 'Sotuv'}: ${lead.studentName}`,
    });
  }
  if (lead.partnerId) await rewardPartner(db, { id: lead.id, partnerId: lead.partnerId, studentId, studentName: lead.studentName });
  return true;
}

/** Hamkor hamyoniga bir lid uchun bir marta mukofot yoziladi (lead_id UNIQUE). */
async function rewardPartner(db: Db, lead: { id: number; partnerId: number; studentId: string; studentName: string }): Promise<void> {
  const [settings] = await db.query(`SELECT partner_reward::float8 AS reward FROM sales_settings WHERE id = 1`);
  // Telefonlar oxirgi 9 raqam bo'yicha solishtiriladi: hamkor o'z farzandini o'zi chaqirgan bo'lsa mukofot yozilmaydi.
  const [partner] = await db.query(
    `SELECT p.id, p.student_id AS "studentId", p.user_id AS "userId",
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
    partner ?? null, Number(settings?.reward ?? 0),
  );
  if (amount <= 0) return;
  const inserted = await db.query(
    `INSERT INTO sales_partner_rewards (partner_id, lead_id, amount) VALUES ($1, $2, $3) ON CONFLICT (lead_id) DO NOTHING RETURNING id`,
    [lead.partnerId, lead.id, amount],
  );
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
  // Lid ham boshqa arizalar kabi ochiq lidlari eng kam sotuvchiga biriktiriladi.
  const sellers: { id: number; open: number }[] = await db.query(
    `SELECT u.id, (SELECT count(*) FROM sales_leads l WHERE l.assignee_id = u.id AND l.status NOT IN ('enrolled', 'rejected'))::int AS open
     FROM users u WHERE u.role = 'sales' AND u.is_active`,
  );
  await db.query(
    `INSERT INTO sales_leads (source, first_name, last_name, phone, phone_digits, course, assignee_id)
     VALUES ('site', $1, $2, $3, $4, $5, $6)`,
    [first.slice(0, 80), rest.join(' ').slice(0, 80), cleanName(application.phone, 30), digits, cleanName(application.course, 150) || null, pickAssignee(sellers, null)],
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
    const run = () => void this.sweepMissedCalls().catch((error) => this.logger.warn(`Ötkazib yuborilgan qöng'iroqlar: ${error instanceof Error ? error.message : error}`));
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
    const rows: { id: number; status: string; callbackAt: Date | null; missedFor: Date | null; assigneeId: number | null; name: string }[] = await this.dataSource.query(
      `SELECT id, status, callback_at AS "callbackAt", missed_for AS "missedFor", assignee_id AS "assigneeId", trim(first_name || ' ' || last_name) AS name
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

  /** Saytdagi va reklama havolasidagi forma: har farzand alohida lead, bitta oila raqami bilan. */
  createPublic(input: PublicLeadInput) {
    return this.createLeads(input, { source: null, assigneeId: null });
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
    let campaignOwner: number | null = null;
    if (input.campaign) {
      const [campaign] = await this.dataSource.query(`SELECT id, created_by AS "ownerId" FROM sales_campaigns WHERE slug = $1 AND is_active`, [input.campaign.trim().toLowerCase().slice(0, 40)]);
      campaignId = campaign?.id ?? null;
      campaignOwner = campaign?.ownerId ?? null;
    }
    let partnerId: number | null = null;
    if (input.partner) {
      const [partner] = await this.dataSource.query(`SELECT id FROM sales_partners WHERE slug = $1 AND is_active`, [input.partner.trim().toLowerCase().slice(0, 40)]);
      partnerId = partner?.id ?? null;
    }
    let assigneeId = opts.assigneeId;
    if (!opts.source) {
      const sellers: { id: number; open: number }[] = await this.dataSource.query(
        `SELECT u.id, (SELECT count(*) FROM sales_leads l WHERE l.assignee_id = u.id AND l.status NOT IN ('enrolled', 'rejected'))::int AS open
         FROM users u WHERE u.role = 'sales' AND u.is_active`,
      );
      assigneeId = pickAssignee(sellers, campaignOwner);
    }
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

  async list(actor: Actor, filter: { status?: string; mine?: boolean; q?: string; due?: boolean; partner?: boolean }) {
    const where: string[] = [];
    const params: unknown[] = [];
    if (filter.status && (LEAD_STATUSES as readonly string[]).includes(filter.status)) { params.push(filter.status); where.push(`l.status = $${params.length}`); }
    if (filter.mine) { params.push(actor.sub); where.push(`l.assignee_id = $${params.length}`); }
    if (filter.partner !== undefined) where.push(filter.partner ? 'l.partner_id IS NOT NULL' : 'l.partner_id IS NULL');
    if (filter.due) where.push(`l.status IN ('callback', 'no_answer', 'interested', 'missed') AND l.callback_at IS NOT NULL AND l.callback_at < date_trunc('day', now() AT TIME ZONE 'Asia/Tashkent') + interval '1 day'`);
    const q = (filter.q ?? '').trim();
    if (q) {
      params.push(`%${q.toLowerCase()}%`);
      const digits = q.replace(/\D/g, '');
      where.push(`(lower(l.first_name || ' ' || l.last_name || ' ' || coalesce(l.parent_name, '')) LIKE $${params.length}
        OR lower(coalesce(l.course, '')) LIKE $${params.length}${digits.length >= 3 ? ` OR l.phone_digits LIKE $${params.push(`%${digits.slice(-9)}%`)}` : ''})`);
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
      firstPaid: firstMonthPaid(Number(row.paid), firstMonthRequired(row.fees ?? [])),
      leftEarly: row.departed && !row.inGroup,
    })));
  }

  async detail(id: number) {
    const [lead] = await this.dataSource.query(`${LEAD_SELECT} WHERE l.id = $1`, [id]);
    if (!lead) throw new NotFoundException('Lead topilmadi.');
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

  /** Qo'ng'iroq natijasi: lead holati yangilanadi; leadni hali hech kim olmagan bo'lsa, qo'ng'iroq qilgan sotuvchiga biriktiriladi. */
  async addCall(id: number, actor: Actor, input: { result: CallResult; note?: string; callbackAt?: string; filialId?: number }) {
    const note = cleanName(input.note, 2000);
    if (input.result === 'note' && !note) throw new BadRequestException('Izoh yozing.');
    const callbackAt = input.callbackAt ? new Date(input.callbackAt) : null;
    if (callbackAt && Number.isNaN(callbackAt.getTime())) throw new BadRequestException('Qayta qo‘ng‘iroq vaqti noto‘g‘ri.');
    if ((input.result === 'callback' || input.result === 'visit_planned') && !callbackAt) {
      throw new BadRequestException(input.result === 'callback' ? 'Qachon qayta qo‘ng‘iroq qilishni belgilang.' : 'Markazga qachon kelishini belgilang.');
    }
    if (input.result === 'visited' && !input.filialId) throw new BadRequestException('Qaysi filialga kelganini tanlang.');
    return this.dataSource.transaction(async (db) => {
      const [lead] = await db.query(`SELECT id, status, assignee_id AS "assigneeId" FROM sales_leads WHERE id = $1 FOR UPDATE`, [id]);
      if (!lead) throw new NotFoundException('Lead topilmadi.');
      if (lead.status === 'enrolled') throw new BadRequestException('Bu lead allaqachon o‘quvchi bo‘lgan.');
      if (lead.assigneeId && lead.assigneeId !== actor.sub && actor.role === 'sales') {
        throw new ForbiddenException('Bu lead boshqa sotuvchiga biriktirilgan.');
      }
      await db.query(`INSERT INTO sales_calls (lead_id, user_id, result, note, callback_at) VALUES ($1, $2, $3, $4, $5)`, [id, actor.sub, input.result, note || null, callbackAt]);
      const status = input.result === 'note' ? (lead.status === 'new' ? 'no_answer' : lead.status) : input.result;
      await db.query(
        `UPDATE sales_leads SET status = $2::text, callback_at = $3, updated_at = now(),
                visited_at = CASE WHEN $2::text = 'visited' THEN coalesce(visited_at, now()) ELSE visited_at END,
                assignee_id = coalesce(assignee_id, CASE WHEN $5::text = 'sales' THEN $4::int END)
         WHERE id = $1`,
        [id, status, status === 'rejected' || status === 'visited' ? null : callbackAt, actor.sub, actor.role],
      );
      if (status === 'visited' && lead.status !== 'visited') {
        const [info] = await db.query(`SELECT trim(first_name || ' ' || last_name) AS name, phone, course FROM sales_leads WHERE id = $1`, [id]);
        await db.query(
          `INSERT INTO user_notifications (user_id, kind, title, body)
           SELECT id, 'sales', 'Sotuvdan odam keldi', $1 FROM users WHERE role = 'manager' AND is_active AND filial_id = $2`,
          [`${info.name} (${info.phone}${info.course ? `, ${info.course}` : ''}) markazga keldi. Qabulda ro‘yxatdan o‘tkazing (lead #${id}).`, input.filialId],
        );
      }
      return { ok: true };
    });
  }

  /** Superadmin leadni boshqa sotuvchiga o'tkazadi. */
  async assign(id: number, assigneeId: number | null) {
    if (assigneeId) {
      const [user] = await this.dataSource.query(`SELECT id FROM users WHERE id = $1 AND role = 'sales' AND is_active`, [assigneeId]);
      if (!user) throw new BadRequestException('Sotuvchi topilmadi.');
    }
    const [row] = await updateReturning(this.dataSource, `UPDATE sales_leads SET assignee_id = $2, updated_at = now() WHERE id = $1 AND student_id IS NULL RETURNING id`, [id, assigneeId]);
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

  async campaigns() {
    return this.dataSource.query(
      `SELECT c.id, c.name, c.slug, c.channel, c.course, c.is_active AS "isActive", c.created_at AS "createdAt",
              count(l.id)::int AS leads, count(l.student_id)::int AS enrolled
       FROM sales_campaigns c LEFT JOIN sales_leads l ON l.campaign_id = c.id
       GROUP BY c.id ORDER BY c.is_active DESC, c.id DESC`,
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
