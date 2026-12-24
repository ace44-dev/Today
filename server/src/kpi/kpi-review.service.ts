import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import type { FilialScope } from '../filials/filial-scope.js';
import { userInScope } from '../filials/user-scope.js';

type Actor = { sub: number; role: string };

/**
 * Kim kimning KPI'sini "ma'lumot noto'g'ri" deb qaytara oladi: keyingi bosqich yoki bo'lim boshlig'i.
 * Superadmin — hammasini.
 */
export const REVIEWABLE_ROLES: Record<string, string[]> = {
  chief_accountant: ['accountant'],
  head_manager: ['manager'],
  head_teacher: ['teacher', 'support_teacher'],
  examiner: ['author'],
};


/** KPI yozuvi qaysi qoida (rol) bo'yicha: superadmin har qanday, qolganlari faqat jadvaldagi rollar. */
function reviewSql(role: string): { sql: string; roles: string[] | null } {
  if (role === 'superadmin') return { sql: 'TRUE', roles: null };
  const roles = REVIEWABLE_ROLES[role];
  if (!roles) throw new ForbiddenException();
  return { sql: 'u.role = ANY($3::text[])', roles };
}

@Injectable()
export class KpiReviewService {
  constructor(private readonly dataSource: DataSource) {}

  /** Joriy va o'tgan oydagi musbat KPI yozuvlari (jarima va olib qo'yilganlar emas) + qaytarilganlar tarixi. */
  async list(actor: Actor, scope: FilialScope) {
    const { sql, roles } = reviewSql(actor.role);
    const entries = await this.dataSource.query(
      `SELECT e.id, e.user_id AS "userId", u.full_name AS "userName", u.role, e.rule_key AS "ruleKey",
              COALESCE(r.label, e.rule_key) AS "ruleLabel", e.label AS detail, e.amount, e.period, e.created_at AS "at"
       FROM kpi_entries e
       JOIN users u ON u.id = e.user_id
       LEFT JOIN kpi_rules r ON r.key = e.rule_key
       WHERE e.amount > 0 AND e.ref_type IS DISTINCT FROM 'penalty'
         AND e.period >= to_char((now() AT TIME ZONE 'Asia/Tashkent') - interval '1 month', 'YYYY-MM')
         AND ${userInScope('u', '$1', scope)} AND e.user_id <> $2 AND ${sql}
       ORDER BY e.created_at DESC LIMIT 400`,
      roles ? [scope.ids, actor.sub, roles] : [scope.ids, actor.sub]);
    const reversals = await this.dataSource.query(
      `SELECT k.id, k.user_id AS "userId", u.full_name AS "userName", COALESCE(r.label, k.rule_key) AS "ruleLabel", k.label AS detail,
              k.amount, k.period, k.reason, b.full_name AS "reversedByName", k.created_at AS "at"
       FROM kpi_reversals k
       LEFT JOIN users u ON u.id = k.user_id
       LEFT JOIN users b ON b.id = k.reversed_by
       LEFT JOIN kpi_rules r ON r.key = k.rule_key
       WHERE (u.id IS NULL OR ${userInScope('u', '$1', scope)}) AND ($2::text = 'superadmin' OR k.reversed_by = $3::int)
       ORDER BY k.created_at DESC LIMIT 200`,
      [scope.ids, actor.role, actor.sub]);
    return { entries, reversals };
  }

  /** KPI yozuvini qaytarib olish: yozuv o'chadi, nusxasi sababi bilan daftarda qoladi, xodimga xabar boradi. */
  async revoke(entryId: number, reason: string, actor: Actor, scope: FilialScope) {
    const text = reason.trim();
    if (text.length < 5) throw new BadRequestException('Nima noto‘g‘ri ekanini yozing (kamida bir necha so‘z).');
    const { sql, roles } = reviewSql(actor.role);
    return this.dataSource.transaction(async (db) => {
      const [entry] = await db.query(
        `SELECT e.id, e.user_id AS "userId", e.rule_key AS "ruleKey", e.amount, e.period, e.ref_type AS "refType", e.ref_id AS "refId",
                e.label, e.filial_id AS "filialId", COALESCE(r.label, e.rule_key) AS "ruleLabel"
         FROM kpi_entries e JOIN users u ON u.id = e.user_id LEFT JOIN kpi_rules r ON r.key = e.rule_key
         WHERE e.id = $4 AND e.amount > 0 AND e.ref_type IS DISTINCT FROM 'penalty'
           AND ${userInScope('u', '$1', scope)} AND e.user_id <> $2 AND ${sql}
         FOR UPDATE OF e`,
        roles ? [scope.ids, actor.sub, roles, entryId] : [scope.ids, actor.sub, null, entryId]);
      if (!entry) throw new NotFoundException('KPI yozuvi topilmadi yoki uni qaytarishga ruxsatingiz yo‘q.');
      await db.query(
        `INSERT INTO kpi_reversals (entry_id, user_id, rule_key, amount, period, ref_type, ref_id, label, filial_id, reason, reversed_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
        [entry.id, entry.userId, entry.ruleKey, entry.amount, entry.period, entry.refType, entry.refId, entry.label, entry.filialId, text, actor.sub]);
      await db.query(`DELETE FROM kpi_entries WHERE id = $1`, [entry.id]);
      const [who] = await db.query(`SELECT full_name FROM users WHERE id = $1`, [actor.sub]);
      await db.query(
        `INSERT INTO user_notifications (user_id, kind, title, body) VALUES ($1, 'kpi_revoked', 'KPI qaytarib olindi', $2)`,
        [entry.userId,
          `«${entry.ruleLabel}»${entry.label ? ` (${entry.label})` : ''}: ${Number(entry.amount).toLocaleString('ru-RU')} so‘m qaytarib olindi. Sabab: ${text}. Tekshirgan: ${who?.full_name ?? 'xodim'}. Rozi bo‘lmasangiz «Murojaatlar» orqali yozing.`]);
      return { ok: true, amount: Number(entry.amount) };
    });
  }
}
