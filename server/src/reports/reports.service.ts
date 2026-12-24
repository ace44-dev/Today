import { BadRequestException, Injectable } from '@nestjs/common';
import { MEMBER_EXPECTED, MEMBER_FEE } from '../finance/owed.js';
import { DataSource } from 'typeorm';
import { TeacherPayrollService } from '../finance/teacher-payroll.service.js';
import { daysAgo, isoDate, parseDate } from '../common/dates.js';
import type { FilialScope } from '../filials/filial-scope.js';
import { runScoped, type QueryFn } from './report-scope.js';

// Barcha so'rovlar [$1 = boshlanish sanasi, $2 = tugash sanasi (shu kun ham kiradi)].
const IN_RANGE = (column: string) =>
  `${column} >= $1::date AND ${column} < ($2::date + 1)`;

/**
 * Xodimlar oyligi (tannarx), HR oylik hisobidan: oylik hisoblangan oyda to'lanadigan summa (jarima va ushlanmalardan keyin),
 * hali hisoblanmagan oyda xodim kartasidagi oylik (ishga kirgan kundan). Har kun = oylik / oydagi kunlar soni.
 * `from` va `to` — SQL ifodalari (sana). Hozirgi kundan keyingi kunlar sanalmaydi. Filial doirasida `employees` va
 * `hr_payroll` ko'rinishlari filialga cheklanadi.
 */
export const payrollBetween = (from: string, to: string) =>
  `COALESCE((SELECT SUM(
       CASE WHEN EXISTS (SELECT 1 FROM hr_payroll r WHERE r.month = to_char(d, 'YYYY-MM'))
            THEN (SELECT SUM(r.net) FROM hr_payroll r WHERE r.month = to_char(d, 'YYYY-MM'))
            ELSE (SELECT COALESCE(SUM(e.pay_amount), 0) FROM employees e
                   WHERE e.pay_type = 'monthly' AND e.pay_amount > 0 AND e.status <> 'dismissed' AND COALESCE(e.hire_date, d::date) <= d::date)
       END / EXTRACT(day FROM (date_trunc('month', d) + interval '1 month - 1 day')))
     FROM generate_series((${from})::date, least((${to})::date, current_date), interval '1 day') d), 0)::numeric(14,0)::float8`;

/**
 * Shu oyning rejasi: markaz pulni faqat o'quvchilardan oladi. Kurs qismi `TeacherPayrollService.groupStatus` dan olinadi
 * (har o'quvchi kelishilgan narxi va unga taqsimlangan to'lov, kutilgandan oshmaydi), shuning uchun Moliya sahifasi bilan
 * bir xil chiqadi. Bu so'rov kitob qismini beradi: shu oy sotilgan kitoblar summasi va ular uchun to'langani.
 */
const BOOK_PLAN_SQL = `SELECT COALESCE(SUM(t.total), 0)::float8 AS expected, COALESCE(SUM(LEAST(t.paid, t.total)), 0)::float8 AS collected
  FROM (SELECT s.unit_price * s.quantity AS total,
               COALESCE((SELECT SUM(p.amount) FROM bf_sale_payments p WHERE p.sale_id = s.id), 0) AS paid
        FROM bf_sales s WHERE s.voided_at IS NULL AND date_trunc('month', s.created_at) = date_trunc('month', current_date)) t`;

type CoursePlan = { expected: number; paid: number };
const planOf = (course: CoursePlan, book?: { expected: number; collected: number }) => ({
  expected: course.expected + (book?.expected ?? 0),
  collected: course.paid + (book?.collected ?? 0),
});

@Injectable()
export class ReportsService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly payroll: TeacherPayrollService,
  ) {}

  /** Rahbar (CEO) bosh sahifasi: bitta so'rovda asosiy ko'rsatkichlar va 6 oylik dinamika. */
  async ceo(scope: FilialScope) {
    const course = await this.payroll.groupStatus(undefined, scope);
    // Imtihon topshirishlari filialga bog'lanmagan (markaziy), shuning uchun faqat "Barcha filiallar"da hisoblanadi.
    return runScoped(this.dataSource, scope, (query) => this.ceoWith(query, scope.all, course));
  }

  private async ceoWith(query: QueryFn, withExams = false, course: CoursePlan = { expected: 0, paid: 0 }) {
    const q = <T = Record<string, unknown>[]>(sql: string, params: unknown[] = []): Promise<T> =>
      query<T>(sql, params);

    const [series, students, funnel, groups, attendance, debt, pace, plan, exams, daily, intakeHistory] = await Promise.all([
      q<{ month: string; course: number; book: number; expenses: number; payroll: number; kpi: number; students: number }[]>(
        `WITH months AS (
           SELECT date_trunc('month', current_date) - make_interval(months => n) AS m
           FROM generate_series(0, 5) n
         )
         SELECT to_char(m, 'YYYY-MM') AS month,
           COALESCE((SELECT SUM(amount) FROM payments WHERE date_trunc('month', paid_at) = m), 0)::float8 AS course,
           COALESCE((SELECT SUM(amount) FROM book_income WHERE date_trunc('month', paid_at) = m), 0)::float8 AS book,
           COALESCE((SELECT SUM(amount) FROM expenses WHERE date_trunc('month', spent_at) = m), 0)::float8 AS expenses,
           ${payrollBetween('m', "m + interval '1 month - 1 day'")} AS payroll,
           COALESCE((SELECT SUM(amount) FROM kpi_entries WHERE period = to_char(m, 'YYYY-MM')), 0)::float8 AS kpi,
           (SELECT COUNT(*) FROM student_intakes WHERE date_trunc('month', created_at) = m)::int AS students
         FROM months ORDER BY m`,
      ),
      q<{ active: number }[]>(
        `SELECT COUNT(DISTINCT m.student_id)::int AS active
         FROM group_members m JOIN groups g ON g.id = m.group_id WHERE g.is_active`,
      ),
      q<{ status: string; count: number }[]>(
        `SELECT status, COUNT(*)::int AS count FROM student_intakes GROUP BY status`,
      ),
      q<{ groups: number; seats: number; filled: number }[]>(
        `SELECT COUNT(*)::int AS groups,
                COALESCE(SUM(g.capacity), 0)::int AS seats,
                COALESCE(SUM((SELECT COUNT(*) FROM group_members m WHERE m.group_id = g.id)), 0)::int AS filled
         FROM groups g WHERE g.is_active`,
      ),
      q<{ period: string; total: number; present: number; avgGrade: number | null }[]>(
        `SELECT CASE WHEN p.lesson_date >= current_date - 30 THEN 'now' ELSE 'prev' END AS period,
                COUNT(*)::int AS total,
                COUNT(*) FILTER (WHERE e.attendance IN ('present', 'late'))::int AS present,
                ROUND(AVG(e.lesson_grade)::numeric, 2)::float8 AS "avgGrade"
         FROM lesson_journal_entries e JOIN lesson_plans p ON p.id = e.lesson_id
         WHERE p.lesson_date >= current_date - 60 AND p.lesson_date <= current_date
         GROUP BY 1`,
      ),
      q<{ debtors: number; total: number }[]>(
        `WITH enrolled AS (
           SELECT m.student_id, ${MEMBER_EXPECTED} AS owed_amount
           FROM group_members m JOIN groups g ON g.id = m.group_id
           WHERE g.is_active AND ${MEMBER_FEE} > 0
         ),
         owed AS (SELECT student_id, SUM(owed_amount)::float8 AS expected FROM enrolled GROUP BY student_id),
         paid AS (
           SELECT p.student_id, SUM(p.amount)::float8 AS paid
           FROM payments p LEFT JOIN groups pg ON pg.id = p.group_id
           WHERE p.student_id IN (SELECT student_id FROM owed) AND (p.group_id IS NULL OR pg.is_active)
           GROUP BY p.student_id
         ),
         d AS (SELECT o.expected - COALESCE(pd.paid, 0) AS debt FROM owed o LEFT JOIN paid pd ON pd.student_id = o.student_id)
         SELECT COUNT(*) FILTER (WHERE debt > 0)::int AS debtors,
                COALESCE(SUM(debt) FILTER (WHERE debt > 0), 0)::float8 AS total
         FROM d`,
      ),
      // O'tgan oyning xuddi shu kunigacha (adolatli taqqoslash: oy hali tugamagan).
      q<{ income: number; students: number }[]>(
        `WITH r AS (
           SELECT date_trunc('month', current_date)::date - interval '1 month' AS a,
                  (date_trunc('month', current_date)::date - interval '1 month') + (current_date - date_trunc('month', current_date)::date) * interval '1 day' AS b
         )
         SELECT COALESCE((SELECT SUM(amount) FROM payments, r WHERE paid_at BETWEEN r.a AND r.b), 0)::float8
                + COALESCE((SELECT SUM(amount) FROM book_income, r WHERE paid_at BETWEEN r.a AND r.b), 0)::float8 AS income,
                (SELECT COUNT(*) FROM student_intakes, r WHERE created_at::date BETWEEN r.a AND r.b)::int AS students`,
      ),
      q<{ expected: number; collected: number }[]>(BOOK_PLAN_SQL),
      withExams
        ? q<{ ungraded: number; aiFailed: number }[]>(
            `SELECT COUNT(*) FILTER (WHERE needs_grading)::int AS ungraded,
                    COUNT(*) FILTER (WHERE ai_status = 'failed' AND needs_grading)::int AS "aiFailed"
             FROM exam_sittings WHERE status = 'submitted'`,
          )
        : Promise.resolve(null),
      // Shu oy kunma-kun tushgan kurs to'lovlari (reja bilan solishtirish uchun).
      q<{ date: string; amount: number }[]>(
        `SELECT d::date::text AS date, COALESCE((SELECT SUM(amount) FROM payments WHERE paid_at::date = d::date), 0)::float8
                + COALESCE((SELECT SUM(amount) FROM book_income WHERE paid_at = d::date), 0)::float8 AS amount
         FROM generate_series(date_trunc('month', current_date), current_date, interval '1 day') d ORDER BY d`,
      ),
      // Oxirgi 12 oyda ro'yxatdan o'tgan yangi o'quvchilar.
      q<{ month: string; count: number }[]>(
        `WITH months AS (SELECT date_trunc('month', current_date) - make_interval(months => n) AS m FROM generate_series(0, 11) n)
         SELECT to_char(m, 'YYYY-MM') AS month, (SELECT COUNT(*) FROM student_intakes WHERE date_trunc('month', created_at) = m)::int AS count
         FROM months ORDER BY m`,
      ),
    ]);

    const att = (period: string) => attendance.find((row) => row.period === period);
    const rate = (row?: { total: number; present: number }) => (row && row.total > 0 ? Math.round((row.present / row.total) * 1000) / 10 : null);
    return {
      series: series.map((row) => ({ ...row, income: row.course + row.book, balance: row.course + row.book - row.expenses - row.payroll - row.kpi })),
      students: { active: students[0]?.active ?? 0, funnel },
      groups: groups[0] ?? { groups: 0, seats: 0, filled: 0 },
      attendance: { rate: rate(att('now')), prevRate: rate(att('prev')), avgGrade: att('now')?.avgGrade ?? null, prevAvgGrade: att('prev')?.avgGrade ?? null },
      debt: debt[0] ?? { debtors: 0, total: 0 },
      prevSameDay: pace[0] ?? { income: 0, students: 0 },
      plan: planOf(course, plan[0]),
      exams: exams ? (exams[0] ?? { ungraded: 0, aiFailed: 0 }) : null,
      charts: { daily, intakeHistory },
    };
  }

  /**
   * Analitika: tanlangan davr bo'yicha barcha ko'rsatkichlar + oldingi teng davr bilan taqqoslash.
   * Tushum = kurs to'lovlari (payments) + kitob to'lovlari (book_income: o'quvchilar kitob uchun to'lagan pul). Xarajat = expenses.
   */
  async analytics(scope: FilialScope, fromInput?: string, toInput?: string) {
    const course = await this.payroll.groupStatus(undefined, scope);
    const [result, filials] = await Promise.all([
      runScoped(this.dataSource, scope, (query) => this.analyticsWith(query, fromInput, toInput, course)),
      this.filialComparison(scope, fromInput, toInput),
    ]);
    const { from, to, prevFrom, prevTo } = result.range;
    const [pay, prevPay, books] = await Promise.all([
      this.payroll.totalBetween(from, to, scope),
      this.payroll.totalBetween(prevFrom, prevTo, scope),
      this.bookCost(scope, from, to, prevFrom, prevTo),
    ]);
    const money = {
      ...result.money,
      teacherPay: pay.teachers, supportPay: pay.supports, bookCost: books.now,
      prev: { ...result.money.prev, teacherPay: prevPay.teachers, supportPay: prevPay.supports, bookCost: books.prev },
    };
    return { ...result, money, filials };
  }

  /**
   * Kitob tannarxi: davrda nashriyotdan qabul qilingan kitoblar narxi (olingan narx × soni). Sotilmay qolgani ham shu
   * yerda chiqim bo'lib turadi, sotilgani esa tushumda. Kitob markaziy olinadi, shuning uchun bitta filialda 0.
   */
  private async bookCost(scope: FilialScope, from: string, to: string, prevFrom: string, prevTo: string) {
    if (!scope.all) return { now: 0, prev: 0 };
    const sum = (a: string, b: string) => `COALESCE((SELECT SUM(COALESCE(l.received_quantity, l.quantity) * l.unit_price)
         FROM bf_print_order_lines l JOIN bf_print_orders o ON o.id = l.print_order_id
        WHERE o.received_at IS NOT NULL AND o.received_at::date BETWEEN ${a}::date AND ${b}::date), 0)::float8`;
    const [row] = await this.dataSource.query<{ now: number; prev: number }[]>(
      `SELECT ${sum('$1', '$2')} AS now, ${sum('$3', '$4')} AS prev`, [from, to, prevFrom, prevTo]);
    return row;
  }

  /**
   * Filiallarni yonma-yon solishtirish (faqat bir nechta filial ko'rinib turganda): tushum, xarajat, yangi o'quvchi,
   * faol guruh, davr davomati, qarzdorlik va guruhlar to'lishi.
   */
  private async filialComparison(scope: FilialScope, fromInput?: string, toInput?: string) {
    if (scope.ids.length < 2) return [];
    const to = parseDate(toInput, isoDate(new Date()));
    const from = parseDate(fromInput, daysAgo(29));
    const rows = await this.dataSource.query<{ id: number; name: string; income: number; expenses: number; students: number; groups: number }[]>(
      `SELECT f.id, f.name,
         COALESCE((SELECT SUM(amount) FROM payments p WHERE p.filial_id = f.id AND p.paid_at BETWEEN $1::date AND $2::date), 0)::float8 AS income,
         COALESCE((SELECT SUM(amount) FROM expenses e WHERE e.filial_id = f.id AND e.spent_at BETWEEN $1::date AND $2::date), 0)::float8 AS expenses,
         (SELECT COUNT(*) FROM student_intakes i WHERE i.filial_id = f.id AND i.created_at::date BETWEEN $1::date AND $2::date)::int AS students,
         (SELECT COUNT(*) FROM groups g WHERE g.filial_id = f.id AND g.is_active)::int AS groups
       FROM filials f WHERE f.id = ANY($3::int[]) ORDER BY f.id`,
      [from, to, scope.ids],
    );
    // Davomat, qarz va to'lish mavjud hisobot so'rovlari bilan, har filial uchun alohida doirada hisoblanadi (raqamlar filial kartasi bilan mos tushadi).
    const extras = await Promise.all(
      rows.map((row) => runScoped(this.dataSource, { ids: [row.id], allowed: [row.id], all: false, writeId: row.id }, (query) => this.filialExtras(query, from, to))),
    );
    return rows.map((row, index) => ({ ...row, ...extras[index] }));
  }

  private async filialExtras(query: QueryFn, from: string, to: string) {
    const [attendance, debt, seats] = await Promise.all([
      query<{ total: number; present: number }[]>(
        `SELECT COUNT(*)::int AS total, COUNT(*) FILTER (WHERE e.attendance IN ('present', 'late'))::int AS present
         FROM lesson_journal_entries e JOIN lesson_plans p ON p.id = e.lesson_id
         WHERE p.lesson_date BETWEEN $1::date AND $2::date`,
        [from, to],
      ),
      query<{ debtors: number; total: number }[]>(
        `WITH enrolled AS (
           SELECT m.student_id, ${MEMBER_EXPECTED} AS owed_amount
           FROM group_members m JOIN groups g ON g.id = m.group_id WHERE g.is_active AND ${MEMBER_FEE} > 0
         ),
         owed AS (SELECT student_id, SUM(owed_amount)::float8 AS expected FROM enrolled GROUP BY student_id),
         paid AS (
           SELECT p.student_id, SUM(p.amount)::float8 AS paid FROM payments p LEFT JOIN groups pg ON pg.id = p.group_id
           WHERE p.student_id IN (SELECT student_id FROM owed) AND (p.group_id IS NULL OR pg.is_active) GROUP BY p.student_id
         ),
         d AS (SELECT o.expected - COALESCE(pd.paid, 0) AS debt FROM owed o LEFT JOIN paid pd ON pd.student_id = o.student_id)
         SELECT COUNT(*) FILTER (WHERE debt > 0)::int AS debtors, COALESCE(SUM(debt) FILTER (WHERE debt > 0), 0)::float8 AS total FROM d`,
        [],
      ),
      query<{ seats: number; filled: number }[]>(
        `SELECT COALESCE(SUM(g.capacity), 0)::int AS seats,
                COALESCE(SUM((SELECT COUNT(*) FROM group_members m WHERE m.group_id = g.id)), 0)::int AS filled
         FROM groups g WHERE g.is_active`,
        [],
      ),
    ]);
    const att = attendance[0] ?? { total: 0, present: 0 };
    return {
      attendanceRate: att.total > 0 ? Math.round((att.present / att.total) * 1000) / 10 : null,
      attendanceTotal: att.total,
      debt: debt[0]?.total ?? 0,
      debtors: debt[0]?.debtors ?? 0,
      seats: seats[0]?.seats ?? 0,
      filled: seats[0]?.filled ?? 0,
    };
  }

  private async analyticsWith(query: QueryFn, fromInput?: string, toInput?: string, course: CoursePlan = { expected: 0, paid: 0 }) {
    const to = parseDate(toInput, isoDate(new Date()));
    const from = parseDate(fromInput, daysAgo(29));
    if (from > to) throw new BadRequestException('Boşlaniş sanasi tugaş sanasidan keyin bölişi mumkin emas.');
    const days = Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) + 1;
    if (days > 800) throw new BadRequestException('Davr 800 kundan oşmasligi kerak.');
    const prevTo = isoDate(new Date(Date.parse(from) - 86_400_000));
    const prevFrom = isoDate(new Date(Date.parse(from) - days * 86_400_000));
    const grain = days <= 45 ? 'day' : days <= 200 ? 'week' : 'month';

    // $1,$2 = davr; $3,$4 = oldingi davr.
    const P = [from, to, prevFrom, prevTo];
    const q = <T = Record<string, unknown>[]>(sql: string, params: unknown[] = P): Promise<T> =>
      query<T>(sql, params);
    const cur = (col: string) => `${col} BETWEEN $1::date AND $2::date`;
    const prv = (col: string) => `${col} BETWEEN $3::date AND $4::date`;
    const buckets = `generate_series(date_trunc('${grain}', $1::date), $2::date, interval '1 ${grain}')`;
    const bucketOf = (col: string) => `date_trunc('${grain}', ${col})::date`;
    // Buyurtma jami summasi: pozitsiyalar yig'indisi.
    const orderTotals = `SELECT order_id, SUM(quantity * COALESCE(unit_price, 0))::float8 AS total FROM book_order_items GROUP BY order_id`;

    const [
      money, series, byMethod, bySubject, byBranch, byCategory,
      studentsNow, studentsSeries, bySource, byStatus, bySchool,
      attendance, attendanceSeries, byGroup,
      apps, appsByCourse,
      bookStatus, topBooks, bookDebt,
      debt, groupsFill,
    ] = await Promise.all([
      q<{ course: number; book: number; expenses: number; payroll: number; kpi: number; pCourse: number; pBook: number; pExpenses: number; pPayroll: number; pKpi: number; payments: number; pPayments: number }[]>(
        `SELECT
           COALESCE((SELECT SUM(amount) FROM payments WHERE ${cur('paid_at')}), 0)::float8 AS course,
           COALESCE((SELECT SUM(amount) FROM book_income WHERE ${cur('paid_at')}), 0)::float8 AS book,
           COALESCE((SELECT SUM(amount) FROM expenses WHERE ${cur('spent_at')}), 0)::float8 AS expenses,
           COALESCE((SELECT SUM(amount) FROM payments WHERE ${prv('paid_at')}), 0)::float8 AS "pCourse",
           COALESCE((SELECT SUM(amount) FROM book_income WHERE ${prv('paid_at')}), 0)::float8 AS "pBook",
           COALESCE((SELECT SUM(amount) FROM expenses WHERE ${prv('spent_at')}), 0)::float8 AS "pExpenses",
           ${payrollBetween('$1::date', '$2::date')} AS payroll,
           COALESCE((SELECT SUM(amount) FROM kpi_entries WHERE ${cur('created_at::date')}), 0)::float8 AS kpi,
           ${payrollBetween('$3::date', '$4::date')} AS "pPayroll",
           COALESCE((SELECT SUM(amount) FROM kpi_entries WHERE ${prv('created_at::date')}), 0)::float8 AS "pKpi",
           (SELECT COUNT(*) FROM payments WHERE ${cur('paid_at')})::int AS payments,
           (SELECT COUNT(*) FROM payments WHERE ${prv('paid_at')})::int AS "pPayments"`,
      ),
      q<{ date: string; course: number; book: number; expenses: number; payroll: number; kpi: number }[]>(
        `SELECT b::date::text AS date,
           COALESCE((SELECT SUM(amount) FROM payments WHERE ${bucketOf('paid_at')} = b::date AND ${cur('paid_at')}), 0)::float8 AS course,
           COALESCE((SELECT SUM(amount) FROM book_income WHERE ${bucketOf('paid_at')} = b::date AND ${cur('paid_at')}), 0)::float8 AS book,
           COALESCE((SELECT SUM(amount) FROM expenses WHERE ${bucketOf('spent_at')} = b::date AND ${cur('spent_at')}), 0)::float8 AS expenses,
           ${payrollBetween('greatest(b::date, $1::date)', `least((b + interval '1 ${grain}')::date - 1, $2::date)`)} AS payroll,
           COALESCE((SELECT SUM(amount) FROM kpi_entries WHERE ${bucketOf('created_at')} = b::date AND ${cur('created_at::date')}), 0)::float8 AS kpi
         FROM ${buckets} b ORDER BY b`,
        [from, to],
      ),
      q(`SELECT method, COUNT(*)::int AS count, SUM(amount)::float8 AS amount FROM payments WHERE ${cur('paid_at')} GROUP BY method ORDER BY amount DESC`, [from, to]),
      q(
        `SELECT COALESCE(NULLIF(g.subject, ''), 'Guruhsiz') AS label, COUNT(*)::int AS count, SUM(p.amount)::float8 AS amount
         FROM payments p LEFT JOIN groups g ON g.id = p.group_id WHERE ${cur('p.paid_at')} GROUP BY 1 ORDER BY amount DESC`,
        [from, to],
      ),
      q(`SELECT branch AS label, COUNT(*)::int AS count, SUM(amount)::float8 AS amount FROM book_income WHERE ${cur('paid_at')} GROUP BY 1 ORDER BY amount DESC`, [from, to]),
      q(`SELECT category AS label, COUNT(*)::int AS count, SUM(amount)::float8 AS amount FROM expenses WHERE ${cur('spent_at')} GROUP BY 1 ORDER BY amount DESC`, [from, to]),
      q<{ now: number; prev: number }[]>(
        `SELECT (SELECT COUNT(*) FROM student_intakes WHERE ${cur('created_at::date')})::int AS now,
                (SELECT COUNT(*) FROM student_intakes WHERE ${prv('created_at::date')})::int AS prev`,
      ),
      q(
        `SELECT b::date::text AS date, (SELECT COUNT(*) FROM student_intakes WHERE ${bucketOf('created_at')} = b::date AND ${cur('created_at::date')})::int AS count
         FROM ${buckets} b ORDER BY b`,
        [from, to],
      ),
      q(`SELECT COALESCE(NULLIF(regexp_replace(source, '[’‘ʻ]', '''', 'g'), ''), 'Noma’lum') AS label, COUNT(*)::int AS count FROM student_intakes WHERE ${cur('created_at::date')} GROUP BY 1 ORDER BY count DESC`, [from, to]),
      q(`SELECT status AS label, COUNT(*)::int AS count FROM student_intakes GROUP BY 1 ORDER BY count DESC`, []),
      q(`SELECT COALESCE(NULLIF(grade, ''), 'Noma’lum') AS label, COUNT(*)::int AS count FROM student_intakes WHERE ${cur('created_at::date')} GROUP BY 1 ORDER BY count DESC LIMIT 8`, [from, to]),
      q<{ period: string; total: number; present: number; late: number; absent: number; lesson: number | null; homework: number | null; conduct: number | null }[]>(
        `SELECT CASE WHEN ${cur('p.lesson_date')} THEN 'now' ELSE 'prev' END AS period,
                COUNT(*)::int AS total,
                COUNT(*) FILTER (WHERE e.attendance = 'present')::int AS present,
                COUNT(*) FILTER (WHERE e.attendance = 'late')::int AS late,
                COUNT(*) FILTER (WHERE e.attendance = 'absent')::int AS absent,
                ROUND(AVG(e.lesson_grade)::numeric, 2)::float8 AS lesson,
                ROUND(AVG(e.homework_grade)::numeric, 2)::float8 AS homework,
                ROUND(AVG(e.conduct_grade)::numeric, 2)::float8 AS conduct
         FROM lesson_journal_entries e JOIN lesson_plans p ON p.id = e.lesson_id
         WHERE ${cur('p.lesson_date')} OR ${prv('p.lesson_date')} GROUP BY 1`,
      ),
      q(
        `SELECT b::date::text AS date,
           (SELECT COUNT(*) FROM lesson_journal_entries e JOIN lesson_plans p ON p.id = e.lesson_id
             WHERE ${bucketOf('p.lesson_date')} = b::date AND ${cur('p.lesson_date')})::int AS total,
           (SELECT COUNT(*) FROM lesson_journal_entries e JOIN lesson_plans p ON p.id = e.lesson_id
             WHERE ${bucketOf('p.lesson_date')} = b::date AND ${cur('p.lesson_date')} AND e.attendance IN ('present', 'late'))::int AS present
         FROM ${buckets} b ORDER BY b`,
        [from, to],
      ),
      q(
        `SELECT g.name AS label, COUNT(*)::int AS total,
                COUNT(*) FILTER (WHERE e.attendance IN ('present', 'late'))::int AS present,
                ROUND(AVG(e.lesson_grade)::numeric, 2)::float8 AS grade
         FROM lesson_journal_entries e JOIN lesson_plans p ON p.id = e.lesson_id JOIN school_groups g ON g.id = p.group_id
         WHERE ${cur('p.lesson_date')} GROUP BY g.id, g.name ORDER BY g.name`,
        [from, to],
      ),
      q<{ now: number; prev: number }[]>(
        `SELECT (SELECT COUNT(*) FROM applications WHERE ${cur('created_at::date')})::int AS now,
                (SELECT COUNT(*) FROM applications WHERE ${prv('created_at::date')})::int AS prev`,
      ),
      q(
        `SELECT c.title AS label, COUNT(*)::int AS count,
                COUNT(*) FILTER (WHERE a.status = 'accepted')::int AS accepted
         FROM applications a JOIN courses c ON c.id = a.course_id WHERE ${cur('a.created_at::date')} GROUP BY c.id, c.title ORDER BY count DESC LIMIT 8`,
        [from, to],
      ),
      q(
        `SELECT o.status AS label, COUNT(*)::int AS count, COALESCE(SUM(t.total), 0)::float8 AS total, COALESCE(SUM(o.paid_amount), 0)::float8 AS paid
         FROM book_orders o LEFT JOIN (${orderTotals}) t ON t.order_id = o.id
         WHERE ${cur('o.created_at::date')} GROUP BY o.status ORDER BY count DESC`,
        [from, to],
      ),
      q(
        `SELECT b.title AS label, SUM(i.quantity)::int AS count, SUM(i.quantity * COALESCE(i.unit_price, 0))::float8 AS amount
         FROM book_order_items i JOIN book_orders o ON o.id = i.order_id JOIN books b ON b.id = i.book_id
         WHERE o.status <> 'cancelled' AND ${cur('o.created_at::date')} GROUP BY b.id, b.title ORDER BY count DESC LIMIT 8`,
        [from, to],
      ),
      q(
        `SELECT COALESCE(NULLIF(o.branch, ''), 'Markaz') AS label, COUNT(*)::int AS count,
                COALESCE(SUM(t.total - o.paid_amount) FILTER (WHERE t.total > o.paid_amount), 0)::float8 AS amount
         FROM book_orders o JOIN (${orderTotals}) t ON t.order_id = o.id
         WHERE o.status <> 'cancelled' GROUP BY 1 HAVING COALESCE(SUM(t.total - o.paid_amount) FILTER (WHERE t.total > o.paid_amount), 0) > 0 ORDER BY amount DESC`,
        [],
      ),
      q<{ debtors: number; total: number }[]>(
        `WITH enrolled AS (
           SELECT m.student_id, ${MEMBER_EXPECTED} AS owed_amount
           FROM group_members m JOIN groups g ON g.id = m.group_id WHERE g.is_active AND ${MEMBER_FEE} > 0
         ),
         owed AS (SELECT student_id, SUM(owed_amount)::float8 AS expected FROM enrolled GROUP BY student_id),
         paid AS (
           SELECT p.student_id, SUM(p.amount)::float8 AS paid FROM payments p LEFT JOIN groups pg ON pg.id = p.group_id
           WHERE p.student_id IN (SELECT student_id FROM owed) AND (p.group_id IS NULL OR pg.is_active) GROUP BY p.student_id
         ),
         d AS (SELECT o.expected - COALESCE(pd.paid, 0) AS debt FROM owed o LEFT JOIN paid pd ON pd.student_id = o.student_id)
         SELECT COUNT(*) FILTER (WHERE debt > 0)::int AS debtors, COALESCE(SUM(debt) FILTER (WHERE debt > 0), 0)::float8 AS total FROM d`,
        [],
      ),
      q(
        `SELECT g.name AS label, g.capacity::int AS capacity, COUNT(m.student_id)::int AS filled
         FROM groups g LEFT JOIN group_members m ON m.group_id = g.id WHERE g.is_active GROUP BY g.id, g.name, g.capacity ORDER BY g.name`,
        [],
      ),
    ]);

    const NORM = (col: string) => `COALESCE(NULLIF(regexp_replace(${col}, '[’‘ʻ]', '''', 'g'), ''), 'Noma’lum')`;
    const [
      payStats, paySizes, byWeekday, history, topGroups, collection, debtBuckets,
      byDistrict, bySubjectInterest, byMedium, byTime, byGoal, exams, cohort, sourceConv, regHistory,
      lessons, gradeDist, attWeekday, byTeacher, atRisk,
      ordersSeries, ordersByBranch, deliveryDays, appsByStatus, appsSeries, usersByRole, topExpenses,
    ] = await Promise.all([
      q<{ avg: number | null; max: number | null }[]>(`SELECT ROUND(AVG(amount))::float8 AS avg, MAX(amount)::float8 AS max FROM payments WHERE ${cur('paid_at')}`, [from, to]),
      q(
        `SELECT CASE WHEN amount < 200000 THEN '< 200 ming' WHEN amount < 400000 THEN '200–400 ming'
                     WHEN amount < 600000 THEN '400–600 ming' WHEN amount < 1000000 THEN '600 ming – 1 mln' ELSE '1 mln +' END AS label,
                MIN(amount)::float8 AS lo, COUNT(*)::int AS count, SUM(amount)::float8 AS amount
         FROM payments WHERE ${cur('paid_at')} GROUP BY 1 ORDER BY lo`,
        [from, to],
      ),
      q(
        `SELECT d.dow::int AS dow,
                COALESCE((SELECT SUM(amount) FROM payments WHERE extract(isodow FROM paid_at) = d.dow AND ${cur('paid_at')}), 0)::float8 AS course,
                COALESCE((SELECT SUM(amount) FROM book_income WHERE extract(isodow FROM paid_at) = d.dow AND ${cur('paid_at')}), 0)::float8 AS book,
                ((SELECT COUNT(*) FROM payments WHERE extract(isodow FROM paid_at) = d.dow AND ${cur('paid_at')})
                 + (SELECT COUNT(*) FROM book_income WHERE extract(isodow FROM paid_at) = d.dow AND ${cur('paid_at')}))::int AS count
         FROM generate_series(1, 7) AS d(dow) ORDER BY d.dow`,
        [from, to],
      ),
      q(
        `WITH months AS (SELECT date_trunc('month', current_date) - make_interval(months => n) AS m FROM generate_series(0, 11) n)
         SELECT to_char(m, 'YYYY-MM') AS month,
           COALESCE((SELECT SUM(amount) FROM payments WHERE date_trunc('month', paid_at) = m), 0)::float8 AS course,
           COALESCE((SELECT SUM(amount) FROM book_income WHERE date_trunc('month', paid_at) = m), 0)::float8 AS book,
           COALESCE((SELECT SUM(amount) FROM expenses WHERE date_trunc('month', spent_at) = m), 0)::float8 AS expenses,
           ${payrollBetween('m', "m + interval '1 month - 1 day'")} AS payroll,
           COALESCE((SELECT SUM(amount) FROM kpi_entries WHERE period = to_char(m, 'YYYY-MM')), 0)::float8 AS kpi
         FROM months ORDER BY m`,
        [],
      ),
      q(
        `SELECT COALESCE(g.name, 'Guruhsiz') AS label, COUNT(*)::int AS count, SUM(p.amount)::float8 AS amount
         FROM payments p LEFT JOIN groups g ON g.id = p.group_id WHERE ${cur('p.paid_at')} GROUP BY 1 ORDER BY amount DESC LIMIT 8`,
        [from, to],
      ),
      q<{ expected: number; collected: number }[]>(BOOK_PLAN_SQL, []),
      q(
        `WITH enrolled AS (
           SELECT m.student_id, ${MEMBER_EXPECTED} AS owed_amount
           FROM group_members m JOIN groups g ON g.id = m.group_id WHERE g.is_active AND ${MEMBER_FEE} > 0
         ),
         owed AS (SELECT student_id, SUM(owed_amount)::float8 AS expected FROM enrolled GROUP BY student_id),
         paid AS (
           SELECT p.student_id, SUM(p.amount)::float8 AS paid FROM payments p LEFT JOIN groups pg ON pg.id = p.group_id
           WHERE p.student_id IN (SELECT student_id FROM owed) AND (p.group_id IS NULL OR pg.is_active) GROUP BY p.student_id
         ),
         d AS (SELECT o.expected - COALESCE(pd.paid, 0) AS debt FROM owed o LEFT JOIN paid pd ON pd.student_id = o.student_id)
         SELECT CASE WHEN debt < 200000 THEN '< 200 ming' WHEN debt < 500000 THEN '200–500 ming'
                     WHEN debt < 1000000 THEN '500 ming – 1 mln' ELSE '1 mln +' END AS label,
                MIN(debt)::float8 AS lo, COUNT(*)::int AS count, SUM(debt)::float8 AS amount
         FROM d WHERE debt > 0 GROUP BY 1 ORDER BY lo`,
        [],
      ),
      q(`SELECT COALESCE(NULLIF(district, ''), 'Noma’lum') AS label, COUNT(*)::int AS count FROM student_intakes WHERE ${cur('created_at::date')} GROUP BY 1 ORDER BY count DESC LIMIT 8`, [from, to]),
      q(`SELECT s AS label, COUNT(*)::int AS count FROM student_intakes, unnest(subjects) s WHERE ${cur('created_at::date')} GROUP BY 1 ORDER BY count DESC LIMIT 8`, [from, to]),
      q(`SELECT ${NORM('medium')} AS label, COUNT(*)::int AS count FROM student_intakes WHERE ${cur('created_at::date')} GROUP BY 1 ORDER BY count DESC`, [from, to]),
      q(`SELECT t AS label, COUNT(*)::int AS count FROM student_intakes, unnest(preferred_times) t WHERE ${cur('created_at::date')} GROUP BY 1 ORDER BY count DESC LIMIT 8`, [from, to]),
      q(`SELECT ${NORM('goal')} AS label, COUNT(*)::int AS count FROM student_intakes WHERE ${cur('created_at::date')} GROUP BY 1 ORDER BY count DESC LIMIT 6`, [from, to]),
      q(
        `SELECT r->>'subject' AS label, COUNT(*)::int AS count,
                ROUND(AVG((r->>'score')::numeric / NULLIF((r->>'total')::numeric, 0) * 100))::int AS percent
         FROM student_intakes s, jsonb_array_elements(s.test_results) r
         WHERE (r->>'completed_at')::timestamptz >= $1::date AND (r->>'completed_at')::timestamptz < ($2::date + 1)
         GROUP BY 1 ORDER BY count DESC`,
        [from, to],
      ),
      q<{ registered: number; tested: number; grouped: number }[]>(
        `SELECT COUNT(*)::int AS registered,
                COUNT(*) FILTER (WHERE jsonb_array_length(test_results) > 0 OR status IN ('tested', 'grouped'))::int AS tested,
                COUNT(*) FILTER (WHERE status = 'grouped')::int AS grouped
         FROM student_intakes WHERE ${cur('created_at::date')}`,
        [from, to],
      ),
      q(
        `SELECT ${NORM('source')} AS label, COUNT(*)::int AS count, COUNT(*) FILTER (WHERE status = 'grouped')::int AS grouped
         FROM student_intakes WHERE ${cur('created_at::date')} GROUP BY 1 ORDER BY count DESC`,
        [from, to],
      ),
      q(
        `WITH months AS (SELECT date_trunc('month', current_date) - make_interval(months => n) AS m FROM generate_series(0, 11) n)
         SELECT to_char(m, 'YYYY-MM') AS month, (SELECT COUNT(*) FROM student_intakes WHERE date_trunc('month', created_at) = m)::int AS count
         FROM months ORDER BY m`,
        [],
      ),
      q<{ lessons: number }[]>(`SELECT COUNT(*)::int AS lessons FROM lesson_plans WHERE ${cur('lesson_date')}`, [from, to]),
      q(
        `SELECT e.lesson_grade::int AS grade, COUNT(*)::int AS count
         FROM lesson_journal_entries e JOIN lesson_plans p ON p.id = e.lesson_id
         WHERE ${cur('p.lesson_date')} AND e.lesson_grade IS NOT NULL GROUP BY 1 ORDER BY 1`,
        [from, to],
      ),
      q(
        `SELECT extract(isodow FROM p.lesson_date)::int AS dow, COUNT(*)::int AS total,
                COUNT(*) FILTER (WHERE e.attendance IN ('present', 'late'))::int AS present
         FROM lesson_journal_entries e JOIN lesson_plans p ON p.id = e.lesson_id
         WHERE ${cur('p.lesson_date')} GROUP BY 1 ORDER BY 1`,
        [from, to],
      ),
      q(
        `SELECT u.full_name AS label, COUNT(DISTINCT p.id)::int AS lessons, COUNT(*)::int AS total,
                COUNT(*) FILTER (WHERE e.attendance IN ('present', 'late'))::int AS present,
                ROUND(AVG(e.lesson_grade)::numeric, 2)::float8 AS grade
         FROM lesson_journal_entries e JOIN lesson_plans p ON p.id = e.lesson_id
         JOIN school_groups g ON g.id = p.group_id JOIN teachers t ON t.id = g.teacher_id JOIN users u ON u.id = t.user_id
         WHERE ${cur('p.lesson_date')} GROUP BY u.id, u.full_name ORDER BY lessons DESC`,
        [from, to],
      ),
      q(
        `SELECT s.full_name AS label, g.name AS "group",
                COUNT(*) FILTER (WHERE e.attendance = 'absent')::int AS absent, COUNT(*)::int AS total
         FROM lesson_journal_entries e JOIN lesson_plans p ON p.id = e.lesson_id
         JOIN school_students s ON s.id = e.student_id JOIN school_groups g ON g.id = p.group_id
         WHERE ${cur('p.lesson_date')} GROUP BY s.id, s.full_name, g.name
         HAVING COUNT(*) FILTER (WHERE e.attendance = 'absent') >= 2 ORDER BY absent DESC, total DESC LIMIT 8`,
        [from, to],
      ),
      q(
        `SELECT b::date::text AS date,
           (SELECT COUNT(*) FROM book_orders WHERE ${bucketOf('created_at')} = b::date AND ${cur('created_at::date')} AND status <> 'cancelled')::int AS count
         FROM ${buckets} b ORDER BY b`,
        [from, to],
      ),
      q(
        `SELECT COALESCE(NULLIF(o.branch, ''), 'Markaz') AS label, COUNT(*)::int AS count,
                COALESCE(SUM(t.total), 0)::float8 AS total, COALESCE(SUM(o.paid_amount), 0)::float8 AS paid
         FROM book_orders o LEFT JOIN (${orderTotals}) t ON t.order_id = o.id
         WHERE o.status <> 'cancelled' AND ${cur('o.created_at::date')} GROUP BY 1 ORDER BY total DESC`,
        [from, to],
      ),
      q<{ days: number | null; count: number }[]>(
        `SELECT ROUND(AVG(extract(epoch FROM (ev.created_at - o.created_at)) / 86400)::numeric, 1)::float8 AS days, COUNT(*)::int AS count
         FROM book_orders o JOIN book_order_events ev ON ev.order_id = o.id AND ev.status = 'delivered'
         WHERE ${cur('o.created_at::date')}`,
        [from, to],
      ),
      q(`SELECT status AS label, COUNT(*)::int AS count FROM applications WHERE ${cur('created_at::date')} GROUP BY 1 ORDER BY count DESC`, [from, to]),
      q(
        `SELECT b::date::text AS date, (SELECT COUNT(*) FROM applications WHERE ${bucketOf('created_at')} = b::date AND ${cur('created_at::date')})::int AS count
         FROM ${buckets} b ORDER BY b`,
        [from, to],
      ),
      q(`SELECT role AS label, COUNT(*)::int AS count FROM users WHERE is_active GROUP BY 1 ORDER BY count DESC`, []),
      q(`SELECT id, spent_at::text AS date, category, note, amount::float8 AS amount FROM expenses WHERE ${cur('spent_at')} ORDER BY amount DESC, spent_at DESC LIMIT 10`, [from, to]),
    ]);

    const m = money[0];
    const att = (period: string) => attendance.find((row) => row.period === period);
    const pct = (part: number, total: number) => (total > 0 ? Math.round((part / total) * 1000) / 10 : null);
    const a = att('now');
    const ap = att('prev');
    return {
      range: { from, to, days, grain, prevFrom, prevTo },
      money: {
        course: m.course, book: m.book, expenses: m.expenses, payroll: m.payroll, kpi: m.kpi,
        prev: { course: m.pCourse, book: m.pBook, expenses: m.pExpenses, payroll: m.pPayroll, kpi: m.pKpi },
        payments: m.payments, prevPayments: m.pPayments,
        series, byMethod, bySubject, byBranch, byCategory,
      },
      students: { now: studentsNow[0].now, prev: studentsNow[0].prev, series: studentsSeries, bySource, byStatus, bySchool },
      attendance: {
        total: a?.total ?? 0, present: a?.present ?? 0, late: a?.late ?? 0, absent: a?.absent ?? 0,
        rate: pct((a?.present ?? 0) + (a?.late ?? 0), a?.total ?? 0),
        prevRate: pct((ap?.present ?? 0) + (ap?.late ?? 0), ap?.total ?? 0),
        grades: { lesson: a?.lesson ?? null, homework: a?.homework ?? null, conduct: a?.conduct ?? null, prevLesson: ap?.lesson ?? null },
        series: attendanceSeries, byGroup,
      },
      applications: { now: apps[0].now, prev: apps[0].prev, byCourse: appsByCourse },
      books: { byStatus: bookStatus, top: topBooks, debtByBranch: bookDebt },
      debt: debt[0] ?? { debtors: 0, total: 0 },
      groups: groupsFill,
      extra: {
        money: { topExpenses, avgPayment: payStats[0]?.avg ?? null, maxPayment: payStats[0]?.max ?? null, sizes: paySizes, byWeekday, history, topGroups, collection: planOf(course, collection[0]), debtBuckets },
        students: { byDistrict, bySubject: bySubjectInterest, byMedium, byTime, byGoal, exams, cohort: cohort[0] ?? { registered: 0, tested: 0, grouped: 0 }, sourceConv, history: regHistory },
        learning: { lessons: lessons[0]?.lessons ?? 0, gradeDist, byWeekday: attWeekday, byTeacher, atRisk },
        books: { ordersSeries, byBranch: ordersByBranch, deliveryDays: deliveryDays[0]?.days ?? null, delivered: deliveryDays[0]?.count ?? 0 },
        applications: { byStatus: appsByStatus, series: appsSeries },
        team: { usersByRole },
      },
    };
  }

  overview(scope: FilialScope, fromInput?: string, toInput?: string) {
    return runScoped(this.dataSource, scope, (query) => this.overviewWith(query, fromInput, toInput));
  }

  private async overviewWith(query: QueryFn, fromInput?: string, toInput?: string) {
    const from = parseDate(fromInput, daysAgo(30));
    const to = parseDate(toInput, isoDate(new Date()));
    const range = [from, to];
    const q = <T = Record<string, unknown>[]>(sql: string, params: unknown[] = range): Promise<T> =>
      query<T>(sql, params);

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
