import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { FinanceControlService } from '../finance/finance-control.service.js';
import { DataSource } from 'typeorm';
import { partnerKind } from './partners-logic.js';
import { makeSlug, phoneKey } from './sales-logic.js';
import { effectiveReward, formatSum, maskCard, partnerLeadStage, walletOf, type PartnerLeadStage } from './partner-bot-logic.js';
import { notifyPartnerTelegram } from './partner-telegram.js';

type Actor = { sub: number; role: string };

const PARTNER_SELECT = `
  SELECT p.id, p.kind, p.full_name AS "fullName", p.phone, p.about, p.birth_year AS "birthYear", p.address, p.profession, p.workplace, p.slug, p.status, p.is_active AS "isActive", p.created_at AS "createdAt",
         p.reward_amount AS "rewardAmount",
         (SELECT count(*)::int FROM sales_leads l WHERE l.partner_id = p.id) AS leads,
         (SELECT count(*)::int FROM sales_leads l WHERE l.partner_id = p.id AND l.student_id IS NOT NULL) AS enrolled,
         (SELECT coalesce(sum(r.amount), 0)::float8 FROM sales_partner_rewards r WHERE r.partner_id = p.id) AS earned,
         (SELECT coalesce(sum(r.amount), 0)::float8 FROM sales_partner_rewards r WHERE r.partner_id = p.id AND r.paid_at IS NULL) AS unpaid
  FROM sales_partners p`;

function clean(value: string | undefined | null, max: number): string {
  return (value ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
}

@Injectable()
export class PartnersService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly finance: FinanceControlService,
  ) {}

  /** Kirgan o'quvchi yoki xodimning hamkor yozuvi (yo'q bo'lsa yaratiladi). */
  private async ensurePartner(actor: Actor): Promise<number> {
    const kind = partnerKind({ role: actor.role }, actor.role === 'student');
    if (kind === 'student') {
      const [student] = await this.dataSource.query(
        `SELECT s.intake_id AS "intakeId", s.full_name AS "fullName", si.phone1 AS phone
           FROM school_students s LEFT JOIN student_intakes si ON si.id = s.intake_id WHERE s.id = $1`,
        [actor.sub],
      );
      if (!student?.intakeId) throw new BadRequestException('Öquvçi kartasi topilmadi.');
      const [found] = await this.dataSource.query(`SELECT id FROM sales_partners WHERE student_id = $1`, [student.intakeId]);
      if (found) return found.id;
      return this.insert('student', { studentId: student.intakeId, fullName: student.fullName, phone: student.phone });
    }
    const [user] = await this.dataSource.query(`SELECT full_name AS "fullName", phone FROM users WHERE id = $1`, [actor.sub]);
    if (!user) throw new NotFoundException('Hisob topilmadi.');
    const [found] = await this.dataSource.query(`SELECT id FROM sales_partners WHERE user_id = $1`, [actor.sub]);
    if (found) return found.id;
    return this.insert('staff', { userId: actor.sub, fullName: user.fullName, phone: user.phone });
  }

  private async insert(kind: 'student' | 'staff' | 'outside', row: { userId?: number; studentId?: string; fullName: string; phone: string | null; about?: string | null }): Promise<number> {
    const phone = clean(row.phone, 30) || null;
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const inserted = await this.dataSource.query(
        `INSERT INTO sales_partners (kind, user_id, student_id, full_name, phone, phone_digits, about, slug)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8) ON CONFLICT DO NOTHING RETURNING id`,
        [kind, row.userId ?? null, row.studentId ?? null, clean(row.fullName, 160) || 'Hamkor', phone, phone ? phoneKey(phone) || null : null, row.about ?? null, makeSlug()],
      );
      if (inserted.length) return inserted[0].id;
      // Bir vaqtda ikki so'rov kelgan bo'lsa, birinchisi yaratgan yozuv qaytadi; aks holda slug to'qnashgan — qayta urinamiz.
      if (row.userId || row.studentId) {
        const [found] = await this.dataSource.query(
          `SELECT id FROM sales_partners WHERE ${row.userId ? 'user_id' : 'student_id'} = $1`,
          [row.userId ?? row.studentId],
        );
        if (found) return found.id;
      }
    }
    throw new BadRequestException('Hamkor havolasini yaratib bo‘lmadi, qayta urinib ko‘ring.');
  }

  /** Profil kartasi: shaxsiy havola, chaqirilgan lidlar va hamyon. */
  async me(actor: Actor) {
    const id = await this.ensurePartner(actor);
    const [partner] = await this.dataSource.query(`${PARTNER_SELECT} WHERE p.id = $1`, [id]);
    const [settings] = await this.dataSource.query(`SELECT partner_reward::float8 AS reward FROM sales_settings WHERE id = 1`);
    const rewards = await this.dataSource.query(
      `SELECT r.id, r.amount::float8 AS amount, r.created_at AS "createdAt", r.paid_at AS "paidAt", r.method,
              trim(l.first_name || ' ' || l.last_name) AS "leadName"
         FROM sales_partner_rewards r JOIN sales_leads l ON l.id = r.lead_id WHERE r.partner_id = $1 ORDER BY r.id DESC LIMIT 50`,
      [id],
    );
    return { partner, reward: effectiveReward(partner?.rewardAmount, Number(settings?.reward ?? 0)), rewards };
  }

  /** Saytdagi "Bizlar bilan hamkorlik" anketasi: tizimda hisobi yo'q odam. Bir telefon bir marta. */
  async publicSignup(input: { fullName: string; phone: string; about?: string }) {
    const fullName = clean(input.fullName, 160);
    if (fullName.length < 3) throw new BadRequestException('Ism va familiyangizni yozing.');
    const phone = clean(input.phone, 30);
    const digits = phoneKey(phone);
    if (digits.length !== 9) throw new BadRequestException('Telefon raqamini to‘g‘ri kiriting.');
    const existingOf = async () => (await this.dataSource.query(
      `SELECT slug, is_active AS "isActive" FROM sales_partners WHERE kind = 'outside' AND phone_digits = $1`, [digits]))[0] as { slug: string; isActive: boolean } | undefined;
    const inactive = () => new BadRequestException('Bu raqam bilan hamkorlik töxtatilgan. Sotuv bölimiga murojaat qiling.');
    const existing = await existingOf();
    if (existing) { if (!existing.isActive) throw inactive(); return { slug: existing.slug, existing: true }; }
    let id: number;
    try {
      id = await this.insert('outside', { fullName, phone, about: clean(input.about, 1000) || null });
    } catch (e) {
      // Bir vaqtda ikki anketa: telefon bo'yicha noyob indeks ikkinchisini to'xtatadi (insert yozuv qaytarmaydi) — birinchisi qaytadi.
      const again = await existingOf();
      if (!again) throw e;
      if (!again.isActive) throw inactive();
      return { slug: again.slug, existing: true };
    }
    const [row] = await this.dataSource.query(`SELECT slug FROM sales_partners WHERE id = $1`, [id]);
    const sellers = (await this.dataSource.query(`SELECT id FROM users WHERE role = 'sales' AND is_active`)).map((u: { id: number }) => u.id);
    if (sellers.length) {
      await this.dataSource.query(
        `INSERT INTO user_notifications (user_id, kind, title, body) SELECT unnest($1::int[]), 'sales', 'Yangi hamkor', $2`,
        [sellers, `${fullName} (${phone}) hamkor bo‘lish uchun anketa to‘ldirdi. Qo‘ng‘iroq qilib tanishing.`],
      );
    }
    return { slug: row.slug, existing: false };
  }

  /** Sotuv bo'limi: hamkorlar ro'yxati. `kind=outside` — "Yangi hamkorlar". */
  list(kind?: string) {
    const valid = ['student', 'staff', 'outside'].includes(kind ?? '') ? kind : null;
    return this.dataSource.query(
      `${PARTNER_SELECT} ${valid ? 'WHERE p.kind = $1' : ''} ORDER BY (p.status = 'new') DESC, p.id DESC LIMIT 500`,
      valid ? [valid] : [],
    );
  }

  async setStatus(id: number, input: { status?: 'new' | 'contacted'; isActive?: boolean; rewardAmount?: number | null }, role: string) {
    // Pul bilan bog'liq: hamkorning alohida mukofotini faqat Yoshulli o'zgartiradi (null — umumiy summaga qaytadi).
    const setReward = input.rewardAmount !== undefined;
    if (setReward && role !== 'superadmin') throw new ForbiddenException('Mukofot summasini faqat Yoshulli özgartiradi.');
    const rows = await this.dataSource.query(
      `UPDATE sales_partners SET status = coalesce($2, status), is_active = coalesce($3, is_active),
              reward_amount = CASE WHEN $4 THEN $5::int ELSE reward_amount END
        WHERE id = $1 RETURNING id`,
      [id, input.status ?? null, input.isActive ?? null, setReward, setReward ? input.rewardAmount : null],
    );
    if (!rows.length) throw new NotFoundException('Hamkor topilmadi.');
    return { ok: true };
  }

  /** Moliya: hamkorlarga to'lanadigan mukofotlar. */
  rewards(unpaidOnly: boolean) {
    return this.dataSource.query(
      `SELECT r.id, r.amount::float8 AS amount, r.created_at AS "createdAt", r.paid_at AS "paidAt", r.method, pu.full_name AS "paidByName",
              p.id AS "partnerId", p.full_name AS "partnerName", p.kind AS "partnerKind", p.phone AS "partnerPhone",
              trim(l.first_name || ' ' || l.last_name) AS "leadName",
              po.method AS "payoutMethod", po.card AS "payoutCard"
         FROM sales_partner_rewards r
         JOIN sales_partners p ON p.id = r.partner_id
         LEFT JOIN sales_partner_payouts po ON po.partner_id = p.id AND po.status = 'open' AND r.paid_at IS NULL
         JOIN sales_leads l ON l.id = r.lead_id
         LEFT JOIN users pu ON pu.id = r.paid_by
        ${unpaidOnly ? 'WHERE r.paid_at IS NULL' : ''}
        ORDER BY r.paid_at IS NULL DESC, r.id DESC LIMIT 500`,
    );
  }

  async payReward(id: number, actor: Actor, method: 'cash' | 'card') {
    // Naqd to'lov kassa zanjiriga kiradi: kassada bor puldan ko'p berib bo'lmaydi (superadmin bundan mustasno).
    if (method === 'cash' && actor.role !== 'superadmin') {
      const [reward] = await this.dataSource.query(`SELECT amount::float8 AS amount FROM sales_partner_rewards WHERE id = $1 AND paid_at IS NULL`, [id]);
      if (!reward) throw new BadRequestException('Mukofot topilmadi yoki allaqachon to‘langan.');
      const cash = await this.finance.cashOf(actor.sub);
      if (Number(reward.amount) > cash.balance + 0.001) {
        throw new BadRequestException(`Kassangizda ${cash.balance.toLocaleString('ru-RU')} söm bor: mukofotni naqd berib bölmaydi`);
      }
    }
    const rows = await this.dataSource.query(
      `UPDATE sales_partner_rewards SET paid_at = now(), paid_by = $2, method = $3 WHERE id = $1 AND paid_at IS NULL RETURNING id`,
      [id, actor.sub, method],
    );
    if (!rows.length) throw new BadRequestException('Mukofot topilmadi yoki allaqachon to‘langan.');
    const [paid] = await this.dataSource.query(
      `SELECT r.partner_id AS "partnerId", r.amount::float8 AS amount,
              (SELECT COALESCE(SUM(x.amount), 0)::float8 FROM sales_partner_rewards x WHERE x.partner_id = r.partner_id AND x.paid_at IS NULL) AS balance
         FROM sales_partner_rewards r WHERE r.id = $1`,
      [id],
    );
    // Hamyon bo'shasa, pul so'rovi yopiladi.
    if (Number(paid.balance) <= 0) {
      await this.dataSource.query(`UPDATE sales_partner_payouts SET status = 'done', closed_at = now() WHERE partner_id = $1 AND status = 'open'`, [paid.partnerId]);
    }
    await notifyPartnerTelegram(this.dataSource, paid.partnerId,
      `✅ <b>${formatSum(paid.amount)}</b> ${method === 'card' ? 'kartangizga ötkazildi' : 'naqd berildi'}.\nHamyonda qoldi: ${formatSum(paid.balance)}.`);
    return { ok: true };
  }

  // ---------- Hamkor boti ----------

  /** Shu hamkorga bir o'quvchi uchun mukofot: alohida summa yoki umumiy summa (ikkalasini Yoshulli qo'yadi). */
  async rewardFor(partnerId: number): Promise<number> {
    const [row] = await this.dataSource.query(
      `SELECT p.reward_amount AS "rewardAmount", (SELECT partner_reward::float8 FROM sales_settings WHERE id = 1) AS global
         FROM sales_partners p WHERE p.id = $1`, [partnerId]);
    return effectiveReward(row?.rewardAmount, Number(row?.global ?? 0));
  }

  /** Hamkor ilovasi: o'zi chaqirgan o'quvchilar va har birining bosqichi (eng yangisi birinchi). */
  async partnerLeads(partnerId: number): Promise<Array<{ id: number; name: string; birthDate: string | null; createdAt: string; stage: PartnerLeadStage; reward: number | null; rewardPaid: boolean }>> {
    const rows = await this.dataSource.query(
      `SELECT l.id, trim(l.first_name || ' ' || l.last_name) AS name, to_char(l.birth_date, 'YYYY-MM-DD') AS "birthDate", l.created_at AS "createdAt",
              l.status, l.visited_at AS "visitedAt", l.student_id AS "studentId", r.amount::float8 AS reward, r.paid_at IS NOT NULL AS "rewardPaid"
         FROM sales_leads l LEFT JOIN sales_partner_rewards r ON r.lead_id = l.id
        WHERE l.partner_id = $1 ORDER BY l.id DESC LIMIT 200`, [partnerId]);
    return rows.map((row: { id: number; name: string; birthDate: string | null; createdAt: string; status: string; visitedAt: unknown; studentId: unknown; reward: number | null; rewardPaid: boolean }) => ({
      id: row.id, name: row.name, birthDate: row.birthDate, createdAt: row.createdAt,
      stage: partnerLeadStage({ status: row.status, visitedAt: row.visitedAt, studentId: row.studentId, rewarded: row.reward !== null }),
      reward: row.reward, rewardPaid: Boolean(row.rewardPaid),
    }));
  }

  /** Telegram hisobi ulangan hamkor. */
  async byTelegram(telegramUserId: string) {
    const [row] = await this.dataSource.query(
      `SELECT id, full_name AS "fullName", slug, is_active AS "isActive", birth_year AS "birthYear", address, profession, workplace
         FROM sales_partners WHERE telegram_user_id = $1`, [telegramUserId]);
    return row as { id: number; fullName: string; slug: string; isActive: boolean; birthYear: number | null; address: string | null; profession: string | null; workplace: string | null } | undefined;
  }

  /** Hamkorlik anketasi (botdagi ilovada bir marta to'ldiriladi, keyin tahrirlanadi). */
  async saveProfile(partnerId: number, input: { fullName: string; birthYear: number; address: string; profession: string; workplace: string }) {
    const clean = (v: string, max: number) => v.replace(/\s+/g, ' ').trim().slice(0, max);
    const fields = { fullName: clean(input.fullName, 160), address: clean(input.address, 200), profession: clean(input.profession, 120), workplace: clean(input.workplace, 160) };
    if (fields.fullName.length < 3) throw new BadRequestException('Ism va familiyangizni yozing.');
    if (!fields.address || !fields.profession || !fields.workplace) throw new BadRequestException('Hamma maydonni töldiring.');
    const year = new Date().getFullYear();
    if (!Number.isInteger(input.birthYear) || input.birthYear < 1930 || input.birthYear > year - 14) throw new BadRequestException('Tuğilgan yilingizni töğri yozing (masalan: 1990).');
    await this.dataSource.query(
      `UPDATE sales_partners SET full_name = $2, birth_year = $3, address = $4, profession = $5, workplace = $6 WHERE id = $1`,
      [partnerId, fields.fullName, input.birthYear, fields.address, fields.profession, fields.workplace]);
    return { ok: true };
  }

  /**
   * Botda raqam ulash: shu raqamli hamkor bo'lsa Telegram'ga bog'lanadi, bo'lmasa saytdagi anketa kabi
   * yangi tashqi hamkor yaratiladi (sotuvchilarga xabar boradi).
   */
  async linkTelegram(input: { telegramUserId: string; phone: string; fullName: string }):
    Promise<{ status: 'linked' | 'created' | 'inactive' | 'taken' | 'bad_phone'; partner?: { id: number; fullName: string; slug: string } }> {
    const digits = phoneKey(input.phone);
    if (digits.length !== 9) return { status: 'bad_phone' };
    const findByPhone = async () => (await this.dataSource.query(
      `SELECT id, full_name AS "fullName", slug, is_active AS "isActive", telegram_user_id AS "telegramUserId"
         FROM sales_partners WHERE phone_digits = $1 ORDER BY (kind = 'outside') DESC, id LIMIT 1`, [digits]))[0] as
      { id: number; fullName: string; slug: string; isActive: boolean; telegramUserId: string | null } | undefined;
    let partner = await findByPhone();
    let status: 'linked' | 'created' = 'linked';
    if (!partner) {
      await this.publicSignup({ fullName: input.fullName.trim().length >= 3 ? input.fullName : `Hamkor ${input.fullName}`.trim(), phone: input.phone, about: 'Telegram bot orqali röyxatdan ötdi' });
      partner = await findByPhone();
      status = 'created';
      if (!partner) return { status: 'bad_phone' };
    }
    if (!partner.isActive) return { status: 'inactive' };
    if (partner.telegramUserId && partner.telegramUserId !== input.telegramUserId) return { status: 'taken' };
    try {
      await this.dataSource.query(`UPDATE sales_partners SET telegram_user_id = $1 WHERE id = $2`, [input.telegramUserId, partner.id]);
    } catch (error) {
      // Bu Telegram hisobi boshqa hamkorga ulangan (noyob indeks).
      if ((error as { code?: string }).code === '23505') return { status: 'taken' };
      throw error;
    }
    return { status, partner: { id: partner.id, fullName: partner.fullName, slug: partner.slug } };
  }

  /** Botdagi "Natijalar" va "Hamyon": lidlar voronkasi, mukofotlar va ochiq pul so'rovi. */
  async botSummary(partnerId: number) {
    const [funnel] = await this.dataSource.query(
      `SELECT count(*)::int AS leads, count(*) FILTER (WHERE visited_at IS NOT NULL OR student_id IS NOT NULL)::int AS visited,
              count(*) FILTER (WHERE student_id IS NOT NULL)::int AS registered
         FROM sales_leads WHERE partner_id = $1`, [partnerId]);
    const rewards = await this.dataSource.query(
      `SELECT r.amount::float8 AS amount, r.paid_at AS "paidAt", r.created_at AS "createdAt", trim(l.first_name || ' ' || l.last_name) AS "leadName"
         FROM sales_partner_rewards r JOIN sales_leads l ON l.id = r.lead_id WHERE r.partner_id = $1 ORDER BY r.id DESC`, [partnerId]);
    const [payout] = await this.dataSource.query(
      `SELECT method, card, amount::float8 AS amount, created_at AS "createdAt" FROM sales_partner_payouts WHERE partner_id = $1 AND status = 'open'`, [partnerId]);
    return {
      funnel: funnel as { leads: number; visited: number; registered: number },
      paidLeads: rewards.length,
      wallet: walletOf(rewards),
      lastRewards: rewards.slice(0, 5) as Array<{ amount: number; paidAt: string | null; createdAt: string; leadName: string }>,
      payout: payout as { method: 'cash' | 'card'; card: string | null; amount: number; createdAt: string } | undefined,
      reward: await this.rewardFor(partnerId),
    };
  }

  /** Hamkor hamyondagi pulni so'raydi: kassirlar va Yoshulli xabar oladi. Bir vaqtda bitta ochiq so'rov. */
  async requestPayout(partnerId: number, method: 'cash' | 'card', card: string | null): Promise<{ amount: number }> {
    const summary = await this.botSummary(partnerId);
    if (summary.wallet.balance <= 0) throw new BadRequestException('Hamyonda hozircha pul yöq.');
    if (summary.payout) throw new BadRequestException('Sörovingiz allaqachon yuborilgan.');
    if (method === 'card' && !/^\d{16}$/.test(card ?? '')) throw new BadRequestException('Karta raqami 16 ta raqam bölişi kerak.');
    try {
      await this.dataSource.query(
        `INSERT INTO sales_partner_payouts (partner_id, method, card, amount) VALUES ($1, $2, $3, $4)`,
        [partnerId, method, method === 'card' ? card : null, Math.round(summary.wallet.balance)],
      );
    } catch (error) {
      if ((error as { code?: string }).code === '23505') throw new BadRequestException('Sörovingiz allaqachon yuborilgan.');
      throw error;
    }
    const [partner] = await this.dataSource.query(`SELECT full_name AS "fullName", phone FROM sales_partners WHERE id = $1`, [partnerId]);
    const how = method === 'card' ? `kartaga (${maskCard(card!)})` : 'naqd';
    // Hamkor filialga bog'lanmagan: xabar mukofot olib kelgan o'quvchilar filiali kassirlariga va markaziy rollarga boradi.
    const filials = (await this.dataSource.query(
      `SELECT DISTINCT si.filial_id AS id FROM sales_partner_rewards r JOIN sales_leads l ON l.id = r.lead_id
         JOIN student_intakes si ON si.id = l.student_id WHERE r.partner_id = $1 AND r.paid_at IS NULL AND si.filial_id IS NOT NULL`,
      [partnerId],
    )).map((row: { id: number }) => row.id);
    await this.dataSource.query(
      `INSERT INTO user_notifications (user_id, kind, title, body)
       SELECT id, 'finance', 'Hamkor pulini söradi', $1 FROM users
        WHERE is_active AND role IN ('accountant', 'chief_accountant', 'superadmin') AND (filial_id IS NULL OR filial_id = ANY($2::int[]))`,
      [`${partner.fullName}${partner.phone ? ` (${partner.phone})` : ''} hamkorlik mukofotini ${how} söradi: ${formatSum(summary.wallet.balance)}. Moliya → Hamkorlarga mukofot.`, filials],
    );
    return { amount: summary.wallet.balance };
  }

  async settings() {
    const [row] = await this.dataSource.query(
      `SELECT missed_grace_min AS "missedGraceMin", missed_fine::float8 AS "missedFine", partner_reward::float8 AS "partnerReward" FROM sales_settings WHERE id = 1`,
    );
    const rules = await this.dataSource.query(`SELECT key, amount::float8 AS amount, active FROM kpi_rules WHERE key IN ('sales_enrolled', 'sales_enrolled_partner')`);
    return { ...row, rules };
  }

  async saveSettings(input: { missedGraceMin?: number; missedFine?: number; partnerReward?: number; rules?: { key: string; amount: number; active: boolean }[] }) {
    await this.dataSource.transaction(async (db) => {
    for (const rule of input.rules ?? []) {
      if (rule.key !== 'sales_enrolled' && rule.key !== 'sales_enrolled_partner') continue;
      await db.query(`UPDATE kpi_rules SET amount = $2, active = $3 WHERE key = $1`, [rule.key, Math.max(0, Math.round(rule.amount)), rule.active]);
    }
    await db.query(
      `UPDATE sales_settings SET missed_grace_min = coalesce($1, missed_grace_min), missed_fine = coalesce($2, missed_fine),
              partner_reward = coalesce($3, partner_reward), updated_at = now() WHERE id = 1`,
      [input.missedGraceMin ?? null, input.missedFine ?? null, input.partnerReward ?? null],
    );
    });
    return this.settings();
  }
}
