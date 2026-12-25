import type { DataSource, EntityManager } from 'typeorm';
import { returnedRows } from '../common/returned-rows.js';
import { dueFor } from './credit-logic.js';

type Db = DataSource | EntityManager;

/** Shu oyda har xodim oylikdan nechta ushlanishi kerak (faol kredit bo'yicha). */
export async function loanDueByUser(db: Db, month: string, userIds: number[]): Promise<Map<number, number>> {
  const result = new Map<number, number>();
  if (!userIds.length) return result;
  const rows: { userId: number; amount: number; months: number; firstMonth: string; repaidBefore: number }[] = await db.query(
    `SELECT l.user_id AS "userId", l.amount::float8 AS amount, l.months, l.first_month AS "firstMonth",
            COALESCE((SELECT SUM(r.amount) FROM credit_repayments r WHERE r.loan_id = l.id AND r.month < $1), 0)::float8 AS "repaidBefore"
       FROM credit_loans l WHERE l.status = 'active' AND l.first_month <= $1 AND l.user_id = ANY($2::int[])`, [month, userIds]);
  for (const row of rows) result.set(row.userId, dueFor(row, month, row.repaidBefore));
  return result;
}

/** Oylik berilganda ushlangan summani yozadi (shu oy uchun qayta yozilsa yangilanadi); to'liq qaytgan kredit "paid" bo'ladi. */
export async function recordRepayment(db: Db, userId: number, month: string, amount: number): Promise<void> {
  const [loan] = await db.query(`SELECT id FROM credit_loans WHERE user_id = $1 AND status IN ('active', 'paid') AND first_month <= $2 ORDER BY id DESC LIMIT 1`, [userId, month]);
  if (!loan || !(amount > 0)) return;
  await db.query(
    `INSERT INTO credit_repayments (loan_id, month, amount) VALUES ($1, $2, $3)
     ON CONFLICT (loan_id, month) DO UPDATE SET amount = EXCLUDED.amount`, [loan.id, month, amount]);
  await settleStatus(db, loan.id);
}

/** Oylik berish bekor qilinsa, shu oy ushlanmasi ham olib tashlanadi. */
export async function clearRepayment(db: Db, userId: number, month: string): Promise<void> {
  const rows = returnedRows(await db.query(
    `DELETE FROM credit_repayments WHERE month = $2 AND loan_id IN (SELECT id FROM credit_loans WHERE user_id = $1) RETURNING loan_id AS id`, [userId, month])) as { id: number }[];
  for (const row of rows) await settleStatus(db, row.id);
}

async function settleStatus(db: Db, loanId: number): Promise<void> {
  await db.query(
    `UPDATE credit_loans l SET
        status = CASE WHEN COALESCE((SELECT SUM(amount) FROM credit_repayments WHERE loan_id = l.id), 0) >= l.amount THEN 'paid' ELSE 'active' END,
        closed_at = CASE WHEN COALESCE((SELECT SUM(amount) FROM credit_repayments WHERE loan_id = l.id), 0) >= l.amount THEN COALESCE(l.closed_at, now()) ELSE NULL END
      WHERE l.id = $1 AND l.status IN ('active', 'paid')`, [loanId]);
}
