import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import { daysAgo, isoDate, parseDate } from '../common/dates.js';
import { returnedRows } from '../common/returned-rows.js';
import type { CreateExpenseDto, CreatePaymentDto } from './finance.dto.js';

const PAYMENT_SELECT = `
  SELECT p.id, p.student_id AS "studentId", s.full_name AS "studentName",
         p.group_id AS "groupId", g.name AS "groupName",
         p.amount::float8 AS amount, p.method, p.paid_at::text AS "paidAt",
         p.note, p.created_at AS "createdAt", u.full_name AS "createdByName"
  FROM payments p
  JOIN student_intakes s ON s.id = p.student_id
  LEFT JOIN groups g ON g.id = p.group_id
  LEFT JOIN users u ON u.id = p.created_by`;

const EXPENSE_SELECT = `
  SELECT e.id, e.category, e.amount::float8 AS amount,
         e.spent_at::text AS "spentAt", e.note, e.created_at AS "createdAt",
         u.full_name AS "createdByName"
  FROM expenses e LEFT JOIN users u ON u.id = e.created_by`;

@Injectable()
export class FinanceService {
  constructor(private readonly dataSource: DataSource) {}

  private range(from?: string, to?: string) {
    return {
      from: parseDate(from, daysAgo(30)),
      to: parseDate(to, isoDate(new Date())),
    };
  }

  // ---- To'lovlar (tushum) ----

  listPayments(from?: string, to?: string) {
    const range = this.range(from, to);
    return this.dataSource.query(
      `${PAYMENT_SELECT}
       WHERE p.paid_at BETWEEN $1::date AND $2::date
       ORDER BY p.paid_at DESC, p.id DESC LIMIT 1000`,
      [range.from, range.to],
    );
  }

  async createPayment(dto: CreatePaymentDto, userId: number) {
    const [student] = await this.dataSource.query(
      `SELECT id FROM student_intakes WHERE id = $1`,
      [dto.studentId],
    );
    if (!student) throw new BadRequestException('O‘quvchi topilmadi.');

    if (dto.groupId !== undefined) {
      const [member] = await this.dataSource.query(
        `SELECT 1 FROM group_members WHERE group_id = $1 AND student_id = $2`,
        [dto.groupId, dto.studentId],
      );
      if (!member) {
        throw new BadRequestException('O‘quvchi bu guruh a’zosi emas.');
      }
    }

    const rows = await this.dataSource.query(
      `INSERT INTO payments (student_id, group_id, amount, method, paid_at, note, created_by)
       VALUES ($1, $2, $3, $4, COALESCE($5::date, current_date), $6, $7)
       RETURNING id`,
      [
        dto.studentId,
        dto.groupId ?? null,
        dto.amount,
        dto.method ?? 'cash',
        dto.paidAt ?? null,
        dto.note?.trim() ?? '',
        userId,
      ],
    );
    const [payment] = await this.dataSource.query(`${PAYMENT_SELECT} WHERE p.id = $1`, [rows[0].id]);
    return payment;
  }

  async deletePayment(id: number) {
    const deleted = returnedRows(
      await this.dataSource.query(`DELETE FROM payments WHERE id = $1 RETURNING id`, [id]),
    );
    if (!deleted[0]) throw new NotFoundException('To‘lov topilmadi.');
    return { message: 'To‘lov o‘chirildi.' };
  }

  // ---- Xarajatlar ----

  listExpenses(from?: string, to?: string) {
    const range = this.range(from, to);
    return this.dataSource.query(
      `${EXPENSE_SELECT}
       WHERE e.spent_at BETWEEN $1::date AND $2::date
       ORDER BY e.spent_at DESC, e.id DESC LIMIT 1000`,
      [range.from, range.to],
    );
  }

  async createExpense(dto: CreateExpenseDto, userId: number) {
    const rows = await this.dataSource.query(
      `INSERT INTO expenses (category, amount, spent_at, note, created_by)
       VALUES ($1, $2, COALESCE($3::date, current_date), $4, $5) RETURNING id`,
      [dto.category.trim(), dto.amount, dto.spentAt ?? null, dto.note?.trim() ?? '', userId],
    );
    const [expense] = await this.dataSource.query(`${EXPENSE_SELECT} WHERE e.id = $1`, [rows[0].id]);
    return expense;
  }

  async deleteExpense(id: number) {
    const deleted = returnedRows(
      await this.dataSource.query(`DELETE FROM expenses WHERE id = $1 RETURNING id`, [id]),
    );
    if (!deleted[0]) throw new NotFoundException('Xarajat topilmadi.');
    return { message: 'Xarajat o‘chirildi.' };
  }

  // ---- Qarzdorlar ----

  /**
   * Faol guruhlardagi o'quvchilarning to'lov qarzi.
   *
   * Hisob: har bir faol guruh uchun `oylik narx × guruhga qo'shilgan oydan hozirgi oygacha
   * (ikkalasi ham kiradi) oylar soni` — kutilgan summa. To'langan summa — o'quvchining
   * guruhsiz yoki faol guruhga bog'langan to'lovlari. Qarz = kutilgan − to'langan (> 0).
   * Narxi belgilanmagan (0) guruhlar hisobga olinmaydi.
   */
  async debts(groupId?: number) {
    const rows: {
      studentId: string;
      fullName: string;
      phone: string;
      parentPhone: string;
      groups: string;
      monthlyTotal: number;
      expected: number;
      paid: number;
      debt: number;
      lastPaymentAt: string | null;
      lastReminderAt: string | null;
    }[] = await this.dataSource.query(
      `WITH enrolled AS (
         SELECT m.student_id, g.id AS group_id, g.name, g.monthly_fee,
                GREATEST(
                  (extract(year FROM current_date)::int * 12 + extract(month FROM current_date)::int)
                  - (extract(year FROM m.joined_at)::int * 12 + extract(month FROM m.joined_at)::int) + 1,
                  0
                ) AS months
         FROM group_members m
         JOIN groups g ON g.id = m.group_id
         WHERE g.is_active AND g.monthly_fee > 0
           AND ($1::int IS NULL OR g.id = $1::int)
       ),
       owed AS (
         SELECT student_id,
                string_agg(name, ', ' ORDER BY name) AS groups,
                SUM(monthly_fee)::float8 AS monthly_total,
                SUM(monthly_fee * months)::float8 AS expected
         FROM enrolled GROUP BY student_id
       ),
       paid AS (
         SELECT p.student_id, SUM(p.amount)::float8 AS paid, MAX(p.paid_at)::text AS last_payment_at
         FROM payments p
         LEFT JOIN groups pg ON pg.id = p.group_id
         WHERE p.student_id IN (SELECT student_id FROM owed)
           AND (p.group_id IS NULL OR pg.is_active)
         GROUP BY p.student_id
       )
       SELECT s.id AS "studentId", s.full_name AS "fullName", s.phone1 AS phone,
              COALESCE(NULLIF(s.father_phone, ''), NULLIF(s.mother_phone, ''), '') AS "parentPhone",
              o.groups, o.monthly_total AS "monthlyTotal", o.expected,
              COALESCE(pd.paid, 0) AS paid,
              (o.expected - COALESCE(pd.paid, 0)) AS debt,
              pd.last_payment_at AS "lastPaymentAt",
              (SELECT MAX(n.created_at) FROM notifications n
               WHERE n.student_id = s.id AND n.kind = 'debt_reminder'
                 AND n.status IN ('sent', 'logged')) AS "lastReminderAt"
       FROM owed o
       JOIN student_intakes s ON s.id = o.student_id
       LEFT JOIN paid pd ON pd.student_id = o.student_id
       WHERE o.expected - COALESCE(pd.paid, 0) > 0
       ORDER BY debt DESC, s.full_name`,
      [groupId ?? null],
    );

    const items = rows.map((row) => ({
      ...row,
      monthsBehind: row.monthlyTotal > 0 ? Math.ceil(row.debt / row.monthlyTotal) : 0,
    }));
    return {
      items,
      totals: {
        students: items.length,
        debt: items.reduce((sum, item) => sum + item.debt, 0),
      },
    };
  }

  // ---- Xulosa ----

  /**
   * Oxirgi `months` oy bo'yicha tushum, xarajat va kitob buyurtmalariga
   * to'langan summa. Kitob buyurtmasi buyurtma sanasi oyiga qo'shiladi.
   */
  async summary(months: number) {
    const rows: {
      month: string;
      income: number;
      expenses: number;
      bookSpend: number;
    }[] = await this.dataSource.query(
      `WITH months AS (
         SELECT date_trunc('month', current_date) - make_interval(months => n) AS m
         FROM generate_series(0, $1::int - 1) n
       )
       SELECT to_char(m, 'YYYY-MM') AS month,
         COALESCE((SELECT SUM(amount) FROM payments
                   WHERE date_trunc('month', paid_at) = m), 0)::float8 AS income,
         COALESCE((SELECT SUM(amount) FROM expenses
                   WHERE date_trunc('month', spent_at) = m), 0)::float8 AS expenses,
         COALESCE((SELECT SUM(paid_amount) FROM book_orders
                   WHERE status <> 'cancelled'
                     AND date_trunc('month', created_at) = m), 0)::float8 AS "bookSpend"
       FROM months ORDER BY m`,
      [months],
    );

    const totals = rows.reduce(
      (acc, row) => ({
        income: acc.income + row.income,
        expenses: acc.expenses + row.expenses,
        bookSpend: acc.bookSpend + row.bookSpend,
      }),
      { income: 0, expenses: 0, bookSpend: 0 },
    );

    return {
      months: rows.map((row) => ({
        ...row,
        balance: row.income - row.expenses - row.bookSpend,
      })),
      totals: { ...totals, balance: totals.income - totals.expenses - totals.bookSpend },
    };
  }
}
