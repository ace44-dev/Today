import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { daysAgo, isoDate, parseDate } from '../common/dates.js';

// Barcha so'rovlar [$1 = boshlanish sanasi, $2 = tugash sanasi (shu kun ham kiradi)].
const IN_RANGE = (column: string) =>
  `${column} >= $1::date AND ${column} < ($2::date + 1)`;

@Injectable()
export class ReportsService {
  constructor(private readonly dataSource: DataSource) {}

  async overview(fromInput?: string, toInput?: string) {
    const from = parseDate(fromInput, daysAgo(30));
    const to = parseDate(toInput, isoDate(new Date()));
    const range = [from, to];
    const q = <T = Record<string, unknown>[]>(sql: string, params: unknown[] = range): Promise<T> =>
      this.dataSource.query(sql, params);

    const [
      registered,
      byStatus,
      bySource,
      exams,
      groups,
      books,
      applications,
      payments,
      expenses,
      bookSpend,
    ] = await Promise.all([
      q<{ count: number }[]>(
        `SELECT COUNT(*)::int AS count FROM student_intakes WHERE ${IN_RANGE('created_at')}`,
      ),
      q(`SELECT status, COUNT(*)::int AS count FROM student_intakes GROUP BY status`, []),
      q(
        `SELECT COALESCE(NULLIF(source, ''), 'Noma’lum') AS source, COUNT(*)::int AS count
         FROM student_intakes WHERE ${IN_RANGE('created_at')}
         GROUP BY 1 ORDER BY count DESC`,
      ),
      q(
        `SELECT r->>'subject' AS subject, (r->>'reached_level')::int AS level,
                COUNT(*)::int AS count,
                ROUND(AVG((r->>'score')::numeric / NULLIF((r->>'total')::numeric, 0) * 100))::int AS "avgPercent"
         FROM student_intakes s, jsonb_array_elements(s.test_results) r
         WHERE (r->>'completed_at')::timestamptz >= $1::date
           AND (r->>'completed_at')::timestamptz < ($2::date + 1)
         GROUP BY 1, 2 ORDER BY 1, 2`,
      ),
      q<{ groups: number; seats: number; filled: number }[]>(
        `SELECT COUNT(*)::int AS groups,
                COALESCE(SUM(g.capacity), 0)::int AS seats,
                COALESCE(SUM((SELECT COUNT(*) FROM group_members m WHERE m.group_id = g.id)), 0)::int AS filled
         FROM groups g WHERE g.is_active`,
        [],
      ),
      q(
        `SELECT o.status, COUNT(*)::int AS count,
                COALESCE(SUM(t.total), 0)::float8 AS total,
                COALESCE(SUM(o.paid_amount), 0)::float8 AS paid
         FROM book_orders o
         LEFT JOIN (SELECT order_id, SUM(quantity * unit_price) AS total
                    FROM book_order_items GROUP BY order_id) t ON t.order_id = o.id
         WHERE ${IN_RANGE('o.created_at')}
         GROUP BY o.status ORDER BY o.status`,
      ),
      q(
        `SELECT status, COUNT(*)::int AS count FROM applications
         WHERE ${IN_RANGE('created_at')} GROUP BY status ORDER BY status`,
      ),
      q<{ total: number }[]>(
        `SELECT COALESCE(SUM(amount), 0)::float8 AS total FROM payments
         WHERE paid_at BETWEEN $1::date AND $2::date`,
      ),
      q<{ total: number }[]>(
        `SELECT COALESCE(SUM(amount), 0)::float8 AS total FROM expenses
         WHERE spent_at BETWEEN $1::date AND $2::date`,
      ),
      q<{ total: number }[]>(
        `SELECT COALESCE(SUM(paid_amount), 0)::float8 AS total FROM book_orders
         WHERE status <> 'cancelled' AND ${IN_RANGE('created_at')}`,
      ),
    ]);

    const income = payments[0].total;
    const manualExpenses = expenses[0].total;
    const bookPaid = bookSpend[0].total;

    return {
      range: { from, to },
      students: { registered: registered[0].count, byStatus, bySource },
      exams,
      groups: groups[0],
      books,
      applications,
      finance: {
        income,
        expenses: manualExpenses,
        bookSpend: bookPaid,
        balance: income - manualExpenses - bookPaid,
      },
    };
  }
}
