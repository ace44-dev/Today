import { BadRequestException, Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { daysAgo, isoDate, parseDate } from '../common/dates.js';
import type { FilialScope } from '../filials/filial-scope.js';
import { pct, summarizeBooks, type BookRow } from './book-economics.js';

@Injectable()
export class BookEconomicsService {
  constructor(private readonly dataSource: DataSource) {}

  private range(fromInput?: string, toInput?: string) {
    const to = parseDate(toInput, isoDate(new Date()));
    const from = parseDate(fromInput, daysAgo(29));
    if (from > to) throw new BadRequestException('Boşlaniş sanasi tugaş sanasidan keyin bölişi mumkin emas.');
    const days = Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) + 1;
    if (days > 3700) throw new BadRequestException('Davr 10 yildan oşmasligi kerak.');
    const prevTo = isoDate(new Date(Date.parse(from) - 86_400_000));
    const prevFrom = isoDate(new Date(Date.parse(from) - days * 86_400_000));
    return { from, to, prevFrom, prevTo, days };
  }

  /**
   * Kitoblar iqtisodi: nashriyotdan olingan (ombor qabul qilgan) va o'quvchilarga berilgan (sotilgan) kitoblar, foyda va foiz,
   * ombor + filiallardagi qoldiq (sotilmay qolganlar ham, joylar bo'yicha). Olish markaziy, shuning uchun faqat "barcha filiallar" ko'rinishida;
   * sotuv tanlangan filiallar bo'yicha.
   */
  async books(scope: FilialScope, fromInput?: string, toInput?: string) {
    const { from, to } = this.range(fromInput, toInput);
    const central = scope.all;
    const rows = await this.dataSource.query<BookRow[]>(
      `WITH recv AS (
         SELECT l.book_id, SUM(COALESCE(l.received_quantity, l.quantity))::int AS qty,
                SUM(COALESCE(l.received_quantity, l.quantity) * l.unit_price)::float8 AS cost
           FROM bf_print_order_lines l JOIN bf_print_orders o ON o.id = l.print_order_id
          WHERE o.received_at IS NOT NULL GROUP BY l.book_id),
       recv_p AS (
         SELECT l.book_id, SUM(COALESCE(l.received_quantity, l.quantity))::int AS qty,
                SUM(COALESCE(l.received_quantity, l.quantity) * l.unit_price)::float8 AS cost
           FROM bf_print_order_lines l JOIN bf_print_orders o ON o.id = l.print_order_id
          WHERE o.received_at IS NOT NULL AND o.received_at::date BETWEEN $1::date AND $2::date GROUP BY l.book_id),
       sold AS (
         SELECT s.book_id, SUM(s.quantity)::int AS qty, SUM(s.quantity * s.unit_price)::float8 AS revenue, SUM(s.paid)::float8 AS collected
           FROM bf_sales s
          WHERE s.voided_at IS NULL AND s.created_at::date BETWEEN $1::date AND $2::date
            AND s.branch_id IN (SELECT book_key FROM filials WHERE id = ANY($3::int[]))
          GROUP BY s.book_id),
       ever AS (SELECT book_id, SUM(quantity)::int AS qty FROM bf_sales WHERE voided_at IS NULL GROUP BY book_id),
       stock AS (SELECT book_id, SUM(delta)::int AS qty FROM bf_movements
                  WHERE $4::boolean OR location_id IN (SELECT book_key FROM filials WHERE id = ANY($3::int[])) GROUP BY book_id)
       SELECT b.id, b.title, b.is_active AS active, COALESCE(b.price, 0)::float8 AS "buyPrice", COALESCE(b.sale_price, b.price, 0)::float8 AS "salePrice",
              ${central ? 'COALESCE(recv_p.qty, 0)' : '0'}::int AS "boughtQty", ${central ? 'COALESCE(recv_p.cost, 0)' : '0'}::float8 AS "boughtCost",
              COALESCE(sold.qty, 0)::int AS "soldQty", COALESCE(sold.revenue, 0)::float8 AS revenue, COALESCE(sold.collected, 0)::float8 AS collected,
              COALESCE(recv.cost / NULLIF(recv.qty, 0), b.price, 0)::float8 AS "unitCost",
              COALESCE(stock.qty, 0)::int AS "stockQty", COALESCE(ever.qty, 0)::int AS "soldEver"
         FROM books b
         LEFT JOIN recv ON recv.book_id = b.id LEFT JOIN recv_p ON recv_p.book_id = b.id
         LEFT JOIN sold ON sold.book_id = b.id LEFT JOIN ever ON ever.book_id = b.id LEFT JOIN stock ON stock.book_id = b.id
        WHERE b.is_active OR COALESCE(sold.qty, 0) > 0 OR COALESCE(stock.qty, 0) > 0
        ORDER BY COALESCE(sold.revenue, 0) DESC, b.title`,
      [from, to, scope.ids, central],
    );
    // Sotilmay qolgan kitoblar qayerda turibdi: ombor va har filial (son, olingan va sotish narxida).
    const places = await this.dataSource.query<{ id: string; name: string; qty: number; cost: number; sale: number; titles: number }[]>(
      `WITH unit AS (
         SELECT b.id, COALESCE(SUM(COALESCE(l.received_quantity, l.quantity) * l.unit_price) / NULLIF(SUM(COALESCE(l.received_quantity, l.quantity)), 0), b.price, 0)::float8 AS cost,
                COALESCE(b.sale_price, b.price, 0)::float8 AS sale
           FROM books b LEFT JOIN bf_print_order_lines l ON l.book_id = b.id
           LEFT JOIN bf_print_orders o ON o.id = l.print_order_id AND o.received_at IS NOT NULL
          GROUP BY b.id),
       left_q AS (
         SELECT m.location_id, m.book_id, SUM(m.delta)::int AS qty FROM bf_movements m
          WHERE $2::boolean OR m.location_id IN (SELECT book_key FROM filials WHERE id = ANY($1::int[]))
          GROUP BY m.location_id, m.book_id HAVING SUM(m.delta) > 0)
       SELECT q.location_id AS id, CASE WHEN q.location_id = 'warehouse' THEN 'Ombor' ELSE COALESCE(f.name, q.location_id) END AS name,
              SUM(q.qty)::int AS qty, COUNT(*)::int AS titles,
              ROUND(SUM(q.qty * u.cost))::float8 AS cost, ROUND(SUM(q.qty * u.sale))::float8 AS sale
         FROM left_q q JOIN unit u ON u.id = q.book_id LEFT JOIN filials f ON f.book_key = q.location_id
        GROUP BY q.location_id, f.name, f.id ORDER BY (q.location_id = 'warehouse') DESC, f.id`,
      [scope.ids, central],
    );
    let supplier: { paid: number; owed: number } | null = null;
    if (central) {
      const [row] = await this.dataSource.query<{ paid: number; allPaid: number; allCost: number }[]>(
        `SELECT COALESCE((SELECT SUM(amount) FROM bf_supplier_payments WHERE voided_at IS NULL AND status = 'confirmed' AND paid_on BETWEEN $1::date AND $2::date), 0)::float8 AS paid,
                COALESCE((SELECT SUM(amount) FROM bf_supplier_payments WHERE voided_at IS NULL AND status = 'confirmed'), 0)::float8 AS "allPaid",
                COALESCE((SELECT SUM(COALESCE(l.received_quantity, l.quantity) * l.unit_price)
                            FROM bf_print_order_lines l JOIN bf_print_orders o ON o.id = l.print_order_id WHERE o.received_at IS NOT NULL), 0)::float8 AS "allCost"`,
        [from, to],
      );
      supplier = { paid: row.paid, owed: Math.max(0, row.allCost - row.allPaid) };
    }
    return { range: { from, to }, central, places, ...summarizeBooks(rows, supplier) };
  }

  /**
   * Xarajatlar statistikasi: shu davrda qancha pul tushdi, qancha xarajat bo'ldi va qancha qoldi; kategoriya ulushi,
   * kim qancha yozgani, oxirgi xarajatlar, 12 oylik tushum va xarajat, filiallar kesimi.
   */
  async expenses(scope: FilialScope, fromInput?: string, toInput?: string) {
    const { from, to } = this.range(fromInput, toInput);
    const where = `(e.filial_id IS NULL OR e.filial_id = ANY($3::int[]))`;
    const incomeOf = (range: string) => `COALESCE((SELECT SUM(p.amount) FROM payments p WHERE p.filial_id = ANY($3::int[]) AND ${range.replace(/@/g, 'p.paid_at')}), 0)
         + COALESCE((SELECT SUM(b.amount) FROM book_income b WHERE b.branch IN (SELECT book_key FROM filials WHERE id = ANY($3::int[])) AND ${range.replace(/@/g, 'b.paid_at')}), 0)`;
    const [cats, incomeRows, byAuthor, top, months, byFilial] = await Promise.all([
      this.dataSource.query<{ label: string; count: number; amount: number }[]>(
        `SELECT e.category AS label, COUNT(*)::int AS count, SUM(e.amount)::float8 AS amount FROM expenses e
          WHERE e.spent_at BETWEEN $1::date AND $2::date AND ${where} GROUP BY 1 ORDER BY 3 DESC`,
        [from, to, scope.ids],
      ),
      // Tushum (kurs to'lovlari + o'quvchilar kitob uchun to'lagani) — boshqaruv panelidagi "Jami tuşum" bilan bir xil.
      this.dataSource.query<{ income: number }[]>(
        `SELECT (${incomeOf('@::date BETWEEN $1::date AND $2::date')})::float8 AS income`,
        [from, to, scope.ids],
      ),
      // Kim qancha xarajat yozgani (masalan moliyachi va filial rahbari): bir odamda ko'p chiqim bo'lsa darrov ko'rinadi.
      this.dataSource.query<{ name: string; count: number; amount: number; noReceipt: number }[]>(
        `SELECT COALESCE(u.full_name, 'Nomaʼlum') AS name, COUNT(*)::int AS count, SUM(e.amount)::float8 AS amount
           FROM expenses e LEFT JOIN users u ON u.id = e.created_by
          WHERE e.spent_at BETWEEN $1::date AND $2::date AND ${where} GROUP BY 1 ORDER BY 3 DESC`,
        [from, to, scope.ids],
      ),
      this.dataSource.query<{ id: number; date: string; category: string; note: string; amount: number }[]>(
        `SELECT e.id, e.spent_at::text AS date, e.category, e.note, e.amount::float8 AS amount FROM expenses e
          WHERE e.spent_at BETWEEN $1::date AND $2::date AND ${where} ORDER BY e.spent_at DESC, e.id DESC LIMIT 40`,
        [from, to, scope.ids],
      ),
      this.dataSource.query<{ month: string; amount: number; income: number }[]>(
        `SELECT to_char(m, 'YYYY-MM') AS month,
                COALESCE((SELECT SUM(e.amount) FROM expenses e WHERE date_trunc('month', e.spent_at) = m AND ${where}), 0)::float8 AS amount,
                (${incomeOf("date_trunc('month', @) = m")})::float8 AS income
           FROM generate_series(date_trunc('month', current_date) - interval '11 months', date_trunc('month', current_date), interval '1 month') m
          WHERE $1::date IS NOT NULL AND $2::date IS NOT NULL ORDER BY m`,
        [from, to, scope.ids],
      ),
      scope.ids.length > 1
        ? this.dataSource.query<{ id: number; name: string; amount: number }[]>(
            `SELECT f.id, f.name, COALESCE(SUM(e.amount), 0)::float8 AS amount FROM filials f
               LEFT JOIN expenses e ON e.filial_id = f.id AND e.spent_at BETWEEN $1::date AND $2::date
              WHERE f.id = ANY($3::int[]) GROUP BY f.id, f.name ORDER BY amount DESC`,
            [from, to, scope.ids],
          )
        : Promise.resolve([]),
    ]);
    const total = cats.reduce((sum, row) => sum + row.amount, 0);
    return {
      range: { from, to },
      total,
      count: cats.reduce((sum, row) => sum + row.count, 0),
      income: incomeRows[0]?.income ?? 0,
      left: (incomeRows[0]?.income ?? 0) - total,
      byAuthor,
      categories: cats.map((row) => ({ ...row, share: pct(row.amount, total) })),
      top,
      months,
      byFilial,
    };
  }
}
