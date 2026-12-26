import type { DataSource, EntityManager } from 'typeorm';

type Db = DataSource | EntityManager;

/** Natija KPI'si bazada "ming so'm" bilan saqlanadi: qoidadagi so'mni ming so'mga yaxlitlaydi. */
export function resultKpiThousands(amount: number): number {
  return Math.max(0, Math.round(amount / 1000));
}

/** Qoida faol bo'lsa uning summasi, aks holda 0. */
export async function ruleAmount(db: Db, key: string): Promise<number> {
  const [row] = await db.query(`SELECT CASE WHEN active THEN amount ELSE 0 END AS amount FROM kpi_rules WHERE key = $1`, [key]);
  return row?.amount ?? 0;
}

export type KpiAward = { userId: number; ruleKey: string; refType: string; refId: string | number; label: string; discountPercent?: number };

/**
 * Ish bajarilganda KPI yozadi. Summa shu paytdagi qoidadan olinadi; qoida o'chiq yoki 0 bo'lsa hech narsa yozilmaydi.
 * Bir ish uchun bir marta (qayta chaqirilsa e'tiborsiz).
 * `discountPercent` faqat qoida "chegirmaga qarab kamaytirish" yoqilgan bo'lsa ta'sir qiladi (summa shu foizga kamayadi).
 * KPI faqat qoidadagi rolga tegishli xodimga yoziladi (masalan, to'lovni superadmin kiritsa, moliyachi KPI'si yozilmaydi).
 */
export async function awardKpi(db: Db, award: KpiAward): Promise<void> {
  await db.query(
    `INSERT INTO kpi_entries (user_id, rule_key, amount, period, ref_type, ref_id, label)
     SELECT $1, r.key, x.amount, to_char(now() AT TIME ZONE 'Asia/Tashkent', 'YYYY-MM'), $3, $4, $5
     FROM kpi_rules r
     CROSS JOIN LATERAL (SELECT CASE WHEN r.discount_scaled THEN round(r.amount * greatest(0, 100 - $6::numeric) / 100)::int ELSE r.amount END AS amount) x
     WHERE r.key = $2 AND r.active AND r.amount > 0 AND x.amount > 0
       AND EXISTS (SELECT 1 FROM users u WHERE u.id = $1 AND u.role = r.role AND u.is_active)
     ON CONFLICT (rule_key, ref_type, ref_id) DO NOTHING`,
    [award.userId, award.ruleKey, award.refType, award.refId, award.label.slice(0, 300), Math.min(100, Math.max(0, award.discountPercent ?? 0))],
  );
}

/** Vazifa bajarilganda yoki KPI olib qo'yilganda: summa qoidadan emas, vazifa/jarimaning o'zidan olinadi (manfiy bo'lishi mumkin). */
export async function recordKpi(
  db: Db,
  entry: { userId: number; ruleKey: 'task' | 'penalty'; amount: number; refType: string; refId: string | number; label: string },
): Promise<void> {
  if (!Number.isInteger(entry.amount) || entry.amount === 0) return;
  await db.query(
    `INSERT INTO kpi_entries (user_id, rule_key, amount, period, ref_type, ref_id, label)
     VALUES ($1, $2, $3, to_char(now() AT TIME ZONE 'Asia/Tashkent', 'YYYY-MM'), $4, $5, $6)
     ON CONFLICT (rule_key, ref_type, ref_id) DO NOTHING`,
    [entry.userId, entry.ruleKey, entry.amount, entry.refType, entry.refId, entry.label.slice(0, 300)],
  );
}

export type KpiLevel = { label: string; amount: number };

/** Natija darajasiga mos summa (katta-kichik harf farqisiz); daraja ro'yxatda bo'lmasa null. */
export function levelAmount(levels: KpiLevel[], score: string): number | null {
  const wanted = score.trim().toLowerCase();
  return levels.find((level) => level.label.trim().toLowerCase() === wanted)?.amount ?? null;
}
