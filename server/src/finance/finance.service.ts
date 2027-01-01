import { groupOwnerSql, type GroupOwner } from '../groups/group-owner.js';
import { TeacherPayrollService } from './teacher-payroll.service.js';
import { ProjectsService } from '../projects/projects.service.js';
import { writeFilial } from '../filials/current-filial.js';
import type { FilialScope } from '../filials/filial-scope.js';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import { daysAgo, isoDate, parseDate } from '../common/dates.js';
import { likeTerm, paginateArray, queryPaged, WhereBuilder, type PageParams, type Paged } from '../common/pagination.js';
import { returnedRows } from '../common/returned-rows.js';
import { awardKpi } from '../kpi/kpi-rules.js';
import { settlePlanNow } from '../kpi/kpi-hooks.js';
import { settleLeadKpi } from '../sales/sales.service.js';
import { averagePercent, fixedPlanAmount, planKpiAmount } from '../kpi/kpi-plan.js';
import { MEMBER_FEE, MEMBER_MONTHS } from './owed.js';
import { UploadsService } from '../uploads/uploads.service.js';
import { CourseCatalogService } from '../course-catalog/course-catalog.service.js';
import { PAYMENT_METHOD_LABEL_MAX, type CreateExpenseDto, type CreatePaymentDto, type UpdateExpenseDto, type UpdatePaymentDto, type UpdatePaymentMethodDto } from './finance.dto.js';
import { groupExpenses } from './expense-export-logic.js';

const PAYMENT_SELECT = `
  SELECT p.id, p.filial_id AS "filialId", p.student_id AS "studentId", s.full_name AS "studentName",
         p.group_id AS "groupId", g.name AS "groupName",
         p.amount::float8 AS amount, p.method, p.paid_at::text AS "paidAt",
         p.note, p.receipt_url AS "receiptUrl", p.created_at AS "createdAt", u.full_name AS "createdByName"
  FROM payments p
  JOIN student_intakes s ON s.id = p.student_id
  LEFT JOIN groups g ON g.id = p.group_id
  LEFT JOIN users u ON u.id = p.created_by`;

const EXPENSE_SELECT = `
  SELECT e.id, e.filial_id AS "filialId", e.category, e.amount::float8 AS amount,
         e.spent_at::text AS "spentAt", e.note, e.receipt_url AS "receiptUrl", e.created_at AS "createdAt", e.method,
         u.full_name AS "createdByName"
  FROM expenses e LEFT JOIN users u ON u.id = e.created_by`;

export type ReportPayment = { studentName: string; groupName: string | null; amount: number; method: string; paidAt: string; note: string; createdByName: string | null };
export type ReportExpense = { category: string; amount: number; spentAt: string; note: string; createdByName: string | null };
export type ReportDebt = { fullName: string; phone: string; parentPhone: string; groups: string; expected: number; paid: number; debt: number; monthsBehind: number; lastPaymentAt: string | null };

@Injectable()
export class FinanceService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly uploads: UploadsService,
    private readonly courseCatalog: CourseCatalogService,
    private readonly payroll: TeacherPayrollService,
    private readonly projects: ProjectsService,
  ) {}

  private range(from?: string, to?: string) {
    return {
      from: parseDate(from, daysAgo(30)),
      to: parseDate(to, isoDate(new Date())),
    };
  }

  // ---- To'lovlar (tushum) ----

  async listPayments(
    from: string | undefined,
    to: string | undefined,
    filters: { q?: string; method?: string; groupId?: number; paging?: PageParams | null },
    scope: FilialScope,
    owner?: GroupOwner,
  ) {
    const range = this.range(from, to);
    const where = new WhereBuilder()
      .add((p) => `p.filial_id = ANY(${p}::int[])`, scope.ids)
      .raw(`(p.group_id IS NULL OR ${groupOwnerSql('g', owner)})`)
      .add((p) => `p.paid_at >= ${p}::date`, range.from)
      .add((p) => `p.paid_at <= ${p}::date`, range.to)
      .add((p) => `p.method = ${p}`, filters.method)
      .add((p) => `p.group_id = ${p}::int`, filters.groupId)
      .add((p) => `(tt_fold(s.full_name) LIKE ${p} OR tt_fold(p.note) LIKE ${p})`, likeTerm(filters.q));
    const result = await queryPaged(this.dataSource, {
      select: PAYMENT_SELECT,
      countFrom: `SELECT COUNT(*)::int AS n FROM payments p
                  JOIN student_intakes s ON s.id = p.student_id
                  LEFT JOIN groups g ON g.id = p.group_id`,
      where,
      orderBy: 'p.paid_at DESC, p.id DESC',
      paging: filters.paging ?? null,
      legacyLimit: 1000,
    });
    if (Array.isArray(result)) return result;
    const [sum] = await this.dataSource.query(
      `SELECT COALESCE(SUM(p.amount), 0)::float8 AS total FROM payments p
       JOIN student_intakes s ON s.id = p.student_id
       LEFT JOIN groups g ON g.id = p.group_id ${where.sql}`,
      where.params,
    );
    return { ...result, totalAmount: sum.total as number };
  }

  async createPayment(dto: CreatePaymentDto, userId: number, scope: FilialScope) {
    const [student] = await this.dataSource.query(
      `SELECT id, full_name AS "fullName", filial_id AS "filialId" FROM student_intakes WHERE id = $1 AND filial_id = ANY($2::int[])`,
      [dto.studentId, scope.ids],
    );
    if (!student) throw new BadRequestException('Öquvçi topilmadi.');

    if (dto.groupId !== undefined) {
      const [member] = await this.dataSource.query(
        `SELECT 1 FROM group_members WHERE group_id = $1 AND student_id = $2`,
        [dto.groupId, dto.studentId],
      );
      if (!member) {
        throw new BadRequestException('Öquvçi bu guruh a’zosi emas.');
      }
    }

    const method = dto.method ?? 'cash';
    const [allowed] = await this.dataSource.query(`SELECT 1 FROM payment_methods WHERE key = $1 AND active`, [method]);
    if (!allowed) throw new BadRequestException('Tölov usuli notöğri yoki öçirilgan.');

    const rows = await this.dataSource.query(
      `INSERT INTO payments (student_id, group_id, amount, method, paid_at, note, created_by, receipt_url, filial_id)
       VALUES ($1, $2, $3, $4, COALESCE($5::date, current_date), $6, $7, $8, $9)
       RETURNING id`,
      [
        dto.studentId,
        dto.groupId ?? null,
        dto.amount,
        method,
        dto.paidAt ?? null,
        dto.note?.trim() ?? '',
        userId,
        dto.receiptUrl || null,
        student.filialId,
      ],
    );
    await awardKpi(this.dataSource, { userId, ruleKey: 'payment_recorded', refType: 'payment', refId: rows[0].id, label: `Tölov: ${student.fullName}` });
    // Hamkasbi o'rniga: guruh boshqa moliyachiniki va bugun shu moliyachi uning o'rnida ishlayapti.
    if (dto.groupId !== undefined) {
      const [covered] = await this.dataSource.query(
        `SELECT 1 FROM groups g JOIN owner_covers c ON c.absent_user_id = g.accountant_user_id AND c.role = 'accountant'
          WHERE g.id = $1 AND c.cover_user_id = $2 AND c.cancelled_at IS NULL
            AND (now() AT TIME ZONE 'Asia/Tashkent')::date BETWEEN c.date_from AND c.date_to LIMIT 1`, [dto.groupId, userId]);
      if (covered) await awardKpi(this.dataSource, { userId, ruleKey: 'accountant_cover_payment', refType: 'payment', refId: rows[0].id, label: `Hamkasbi o‘rniga tölov: ${student.fullName}` });
    }
    await settlePlanNow({ filialId: student.filialId });
    // Lead o'quvchisi birinchi oylikni to'liq to'lasa, sotuvchiga KPI yoziladi.
    await settleLeadKpi(this.dataSource, dto.studentId).catch(() => undefined);
    const [payment] = await this.dataSource.query(`${PAYMENT_SELECT} WHERE p.id = $1`, [rows[0].id]);
    return payment;
  }

  // ---- To'lov usullari ro'yxati ----

  /** Hamma usullar (yashirinlari ham, eski to'lovlar nomini ko'rsatishi uchun); `active` bo'yicha tanlanadi. */
  listPaymentMethods() {
    return this.dataSource.query(`SELECT key, label, active FROM payment_methods ORDER BY sort, created_at, key`);
  }

  private cleanMethodLabel(raw: string): string {
    const label = raw.trim().replace(/\s+/g, ' ');
    if (label.length < 2) throw new BadRequestException('Usul nomi kamida 2 belgi bölsin.');
    if (label.length > PAYMENT_METHOD_LABEL_MAX) throw new BadRequestException(`Usul nomi ${PAYMENT_METHOD_LABEL_MAX} belgidan oşmasin.`);
    return label;
  }

  async createPaymentMethod(rawLabel: string) {
    const label = this.cleanMethodLabel(rawLabel);
    const [same] = await this.dataSource.query(`SELECT 1 FROM payment_methods WHERE lower(label) = lower($1)`, [label]);
    if (same) throw new ConflictException('Bunday tölov usuli bor.');
    const [row] = await this.dataSource.query(
      `INSERT INTO payment_methods (key, label, sort)
       VALUES ('m' || nextval('payment_method_key_seq'), $1, COALESCE((SELECT max(sort) FROM payment_methods), 0) + 1)
       RETURNING key, label, active`,
      [label],
    );
    return row;
  }

  async updatePaymentMethod(key: string, dto: UpdatePaymentMethodDto) {
    const [current] = await this.dataSource.query(`SELECT key, label, active FROM payment_methods WHERE key = $1`, [key]);
    if (!current) throw new NotFoundException('Tölov usuli topilmadi.');
    const label = dto.label === undefined ? current.label : this.cleanMethodLabel(dto.label);
    const active = dto.active ?? current.active;
    if (label.toLowerCase() !== String(current.label).toLowerCase()) {
      const [same] = await this.dataSource.query(`SELECT 1 FROM payment_methods WHERE lower(label) = lower($1) AND key <> $2`, [label, key]);
      if (same) throw new ConflictException('Bunday tölov usuli bor.');
    }
    if (current.active && !active) {
      const [{ count }] = await this.dataSource.query(`SELECT count(*)::int AS count FROM payment_methods WHERE active AND key <> $1`, [key]);
      if (count === 0) throw new BadRequestException('Kamida bitta faol tölov usuli qolishi kerak.');
    }
    const [row] = returnedRows(await this.dataSource.query(`UPDATE payment_methods SET label = $2, active = $3 WHERE key = $1 RETURNING key, label, active`, [key, label, active]));
    return row;
  }

  /**
   * Oylik reja: shu oy guruhlarga qo'shilgan hamma o'quvchining to'lashi kerak summasi (suhbatda kelishilgan narx;
   * oy ichida kelgan o'quvchida birinchi oy summasi). Kirim: shu oy qabul qilingan to'lovlar. Mukofot: moliyachining shu oy KPI'si.
   */
  async monthPlan(monthParam: string | undefined, userId: number, role: string, scope: FilialScope) {
    const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(monthParam ?? '') ? (monthParam as string) : isoDate(new Date()).slice(0, 7);
    const start = `${month}-01`;
    // Filialda bir nechta moliyachi bo'lsa, faqat o'ziga biriktirilgan guruhlar hisoblanadi (moliyachi KPI'si bilan bir xil).
    let strict = false;
    if (role === 'accountant') {
      const [{ count }] = await this.dataSource.query(`SELECT count(*)::int AS count FROM users WHERE role = 'accountant' AND is_active AND filial_id = ANY($1::int[])`, [scope.ids]);
      strict = count > 1;
    }
    const owner: GroupOwner = { role, userId, strict };
    const [plan] = await this.dataSource.query(
      `SELECT COALESCE(SUM(CASE
                WHEN date_trunc('month', m.joined_at AT TIME ZONE 'Asia/Tashkent')::date = $1::date
                  THEN COALESCE(m.first_month_fee, ${MEMBER_FEE})
                WHEN m.joined_at AT TIME ZONE 'Asia/Tashkent' < $1::date THEN ${MEMBER_FEE}
                ELSE 0 END), 0)::float8 AS plan,
              COUNT(*) FILTER (WHERE (m.joined_at AT TIME ZONE 'Asia/Tashkent')::date < ($1::date + interval '1 month'))::int AS students
       FROM group_members m JOIN groups g ON g.id = m.group_id
       WHERE g.is_active AND g.filial_id = ANY($2::int[]) AND ${groupOwnerSql('g', owner)}
         AND (m.joined_at AT TIME ZONE 'Asia/Tashkent')::date < ($1::date + interval '1 month')
         AND (m.project_from IS NULL OR (m.project_from >= $1::date AND m.project_from > (m.joined_at AT TIME ZONE 'Asia/Tashkent')::date)
              OR m.project_to < ($1::date + interval '1 month'))`,
      [start, scope.ids],
    );
    const [income] = await this.dataSource.query(
      `SELECT COALESCE(SUM(p.amount), 0)::float8 AS income FROM payments p
        LEFT JOIN groups g ON g.id = p.group_id
        WHERE p.filial_id = ANY($2::int[]) AND p.paid_at >= $1::date AND p.paid_at < ($1::date + interval '1 month')
          AND (p.group_id IS NULL OR ${groupOwnerSql('g', owner)})`,
      [start, scope.ids],
    );
    if (role === 'accountant') await settlePlanNow({ userId });
    // Mukofot: moliyachining o'z KPI'si; superadmin va boshqalar ko'rganda hamma moliyachilar yig'indisi.
    // Bosh moliyachi o'z KPI'sini ko'radi (moliyachilar o'rtachasidan).
    const own = role === 'accountant' || role === 'chief_accountant';
    const [reward] = await this.dataSource.query(
      `SELECT COALESCE(SUM(e.amount), 0)::float8 AS reward
         FROM kpi_entries e JOIN users u ON u.id = e.user_id
        WHERE e.period = $1 AND u.role = $5 AND ($2::boolean OR e.user_id = $3)
          AND (e.filial_id IS NULL OR e.filial_id = ANY($4::int[]))`,
      [month, !own, userId, scope.ids, role === 'chief_accountant' ? 'chief_accountant' : 'accountant'],
    );
    // Reja va bajarilishi moliyachi KPI'si bilan bir xil hisobdan olinadi (planTotals).
    const totals = await this.planTotals(month, scope, owner);
    // "Jami kirim": shu oy qabul qilingan to'lovlar + (markaz ko'rinishida) shu oy kitob uchun olingan pul.
    const [bookCash] = scope.all
      ? await this.dataSource.query(
          `SELECT COALESCE(SUM(amount), 0)::float8 AS income FROM book_income
            WHERE paid_at >= $1::date AND paid_at < ($1::date + interval '1 month')`,
          [start],
        )
      : [{ income: 0 }];
    const total = totals.expected;
    const collected = totals.paid;
    const chief = role === 'chief_accountant';
    // Bosh moliyachi foizi — moliyachilar foizining o'rtachasi (KPI'si shundan), qolganlarda yig'ilgan / plan.
    const kpiPercent = chief ? (await this.accountantsPlan(month, scope)).average : total > 0 ? (collected / total) * 100 : 0;
    const percent = chief ? Math.round(kpiPercent * 10) / 10 : total > 0 ? Math.round((collected / total) * 1000) / 10 : 0;
    // Plan KPI qoidasi: eng ko'pi bilan qancha, qanday chegaradan boshlab va hozirgi foizda qancha (moliyachi o'z kartasida ko'radi).
    const [rule] = await this.dataSource.query(
      `SELECT amount, currency, usd_rate AS "usdRate", min_percent AS "minPercent", active FROM kpi_rules WHERE key = $1`,
      [chief ? 'chief_accountant_plan' : 'accountant_plan'],
    );
    const fixed = rule?.active ? fixedPlanAmount(rule) : 0;
    const minPercent: number = rule?.minPercent ?? 0;
    const [{ groups }] = await this.dataSource.query(
      `SELECT count(*)::int AS groups FROM groups g WHERE g.is_active AND g.filial_id = ANY($1::int[]) AND ${groupOwnerSql('g', owner)}`,
      [scope.ids],
    );
    return {
      month, plan: total, students: plan.students, income: income.income + bookCash.income, collected, percent, reward: reward.reward,
      groups, kpiMax: fixed, minPercent, percentKind: chief ? 'average' : 'total',
      parts: { course: { expected: totals.courseExpected, paid: totals.coursePaid }, book: { expected: totals.bookExpected, paid: totals.bookPaid }, project: { expected: totals.projectExpected, paid: totals.projectPaid } },
      // Qoida dollarda bo'lsa karta ham dollarda ko'rsatadi (summalar so'mda keladi, kurs bilan bo'linadi).
      kpiCurrency: rule?.currency === 'USD' && Number(rule.usdRate) > 0 ? 'USD' : 'UZS', kpiUsdRate: Number(rule?.usdRate) || 0, kpiNow: planKpiAmount(fixed, kpiPercent, minPercent),
    };
  }

  /**
   * Har moliyachining oylik plani (KPI hisobi bilan bir xil): kurs, kitob, 2+6 o'quvchi qismi va foizi.
   * `average` — rejasi bor moliyachilar foizining o'rtachasi (bosh moliyachi KPI'si shundan).
   */
  async accountantsPlan(monthParam: string | undefined, scope: FilialScope) {
    const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(monthParam ?? '') ? (monthParam as string) : isoDate(new Date()).slice(0, 7);
    const accountants: { id: number; fullName: string; filialId: number; filialName: string; sole: boolean }[] = await this.dataSource.query(
      `SELECT u.id, u.full_name AS "fullName", u.filial_id AS "filialId", f.name AS "filialName",
              (SELECT count(*) FROM users x WHERE x.role = 'accountant' AND x.is_active AND x.filial_id = u.filial_id) = 1 AS sole
         FROM users u JOIN filials f ON f.id = u.filial_id
        WHERE u.role = 'accountant' AND u.is_active AND u.filial_id = ANY($1::int[])
        ORDER BY f.name, u.full_name`,
      [scope.ids],
    );
    const rows = [];
    for (const a of accountants) {
      const one = { ids: [a.filialId], allowed: [a.filialId], all: true, writeId: a.filialId };
      const t = await this.planTotals(month, one, { role: 'accountant', userId: a.id, strict: !a.sole });
      rows.push({
        userId: a.id, fullName: a.fullName, filialName: a.filialName,
        course: { expected: t.courseExpected, paid: t.coursePaid }, book: { expected: t.bookExpected, paid: t.bookPaid },
        project: { expected: t.projectExpected, paid: t.projectPaid },
        expected: t.expected, paid: t.paid, percent: t.expected > 0 ? Math.round((t.paid / t.expected) * 1000) / 10 : null,
      });
    }
    const average = averagePercent(rows.filter((r) => r.percent !== null).map((r) => r.percent as number));
    return { month, rows, average: Math.round(average * 10) / 10 };
  }

  /**
   * Oylik plan va undan yig'ilgani: kurs puli (guruhlar bo'yicha, har o'quvchi uchun kutilgandan oshmaydi) + shu filial(lar) kitob savdosi
   * + 2+6 o'quvchi to'laydigan qismi.
   * Kitob savdosi guruhga bog'lanmagan, shuning uchun u faqat guruhlari ajratilmagan ko'rinishga kiradi (moliyachiga qat'iy biriktirilgan
   * guruhlar bilan ishlaganda kitob hisobga olinmaydi). Moliya kartalari va moliyachi KPI'si shu yagona hisobdan foydalanadi.
   */
  async planTotals(period: string, scope: FilialScope, owner?: GroupOwner, extraDays = 0): Promise<{ expected: number; paid: number; courseExpected: number; coursePaid: number; bookExpected: number; bookPaid: number; projectExpected: number; projectPaid: number }> {
    const course = await this.payroll.groupStatus(period, scope, owner, extraDays);
    const [book] = owner?.strict
      ? [{ expected: 0, collected: 0 }]
      : await this.dataSource.query(
          `SELECT COALESCE(SUM(t.total), 0)::float8 AS expected, COALESCE(SUM(LEAST(t.paid, t.total)), 0)::float8 AS collected
             FROM (SELECT s.unit_price * s.quantity AS total, COALESCE((SELECT SUM(p.amount) FROM bf_sale_payments p WHERE p.sale_id = s.id), 0) AS paid
                     FROM bf_sales s
                    WHERE s.voided_at IS NULL AND s.created_at >= $1::date AND s.created_at < ($1::date + interval '1 month')
                      AND s.branch_id IN (SELECT book_key FROM filials WHERE id = ANY($2::int[]))) t`,
          [`${period}-01`, scope.ids],
        );
    // 2+6: o'quvchi o'zi to'laydigan qism (davlat puli moliyachiga bog'liq emas, planga kirmaydi).
    const project = await this.projects.studentPlan(period, scope.ids, groupOwnerSql('lg', owner));
    return {
      expected: course.expected + book.expected + project.expected,
      paid: course.paid + book.collected + project.paid,
      courseExpected: course.expected,
      coursePaid: course.paid,
      bookExpected: book.expected,
      bookPaid: book.collected,
      projectExpected: project.expected,
      projectPaid: project.paid,
    };
  }

  async coursePrices() {
    const rows: { course: string; price: number }[] = await this.dataSource.query(
      `SELECT course_name AS course, monthly_price::float8 AS price FROM course_prices`,
    );
    const byName = new Map(rows.map((row) => [row.course, row.price]));
    const courses: { name: string }[] = await this.courseCatalog.list(false);
    return courses.map(({ name }) => ({ course: name, price: byName.get(name) ?? 0 }));
  }

  async saveCoursePrices(items: { course: string; price: number }[]) {
    const known = new Set((await this.courseCatalog.defs()).map((course) => course.name));
    for (const item of items) {
      if (!known.has(item.course)) throw new BadRequestException(`Noma’lum kurs: ${item.course}`);
    }
    await this.dataSource.transaction(async (manager) => {
      for (const item of items) {
        await manager.query(
          `INSERT INTO course_prices (course_name, monthly_price) VALUES ($1, $2)
           ON CONFLICT (course_name) DO UPDATE SET monthly_price = EXCLUDED.monthly_price, updated_at = now()`,
          [item.course, item.price],
        );
      }
    });
    return this.coursePrices();
  }

  /** Superadmin: to'lovni tahrirlash (summa, usul, sana, izoh). Reja KPI qayta hisoblanadi. */
  async updatePayment(id: number, dto: UpdatePaymentDto) {
    const [current] = await this.dataSource.query(`SELECT id, filial_id AS "filialId" FROM payments WHERE id = $1`, [id]);
    if (!current) throw new NotFoundException('Tölov topilmadi.');
    if (dto.method !== undefined) {
      const [allowed] = await this.dataSource.query(`SELECT 1 FROM payment_methods WHERE key = $1`, [dto.method]);
      if (!allowed) throw new BadRequestException('Bunday tölov usuli yöq.');
    }
    await this.dataSource.query(
      `UPDATE payments SET amount = COALESCE($2, amount), method = COALESCE($3, method), paid_at = COALESCE($4::date, paid_at),
              note = COALESCE($5, note) WHERE id = $1`,
      [id, dto.amount ?? null, dto.method ?? null, dto.paidAt ?? null, dto.note === undefined ? null : dto.note.trim()]);
    await settlePlanNow({ filialId: current.filialId });
    const [payment] = await this.dataSource.query(`${PAYMENT_SELECT} WHERE p.id = $1`, [id]);
    return payment;
  }

  async deletePayment(id: number) {
    const deleted = returnedRows(
      await this.dataSource.query(`DELETE FROM payments WHERE id = $1 RETURNING id, receipt_url`, [id]),
    );
    if (!deleted[0]) throw new NotFoundException('Tölov topilmadi.');
    await this.dataSource.query(`DELETE FROM kpi_entries WHERE rule_key = 'payment_recorded' AND ref_type = 'payment' AND ref_id = $1`, [String(id)]);
    await this.uploads.remove((deleted[0] as { receipt_url?: string }).receipt_url);
    await settlePlanNow();
    return { message: 'Tölov öçirildi.' };
  }

  // ---- Xarajatlar ----

  async listExpenses(
    from: string | undefined,
    to: string | undefined,
    filters: { q?: string; category?: string; paging?: PageParams | null },
    scope: FilialScope,
  ) {
    const range = this.range(from, to);
    const where = new WhereBuilder()
      .add((p) => `e.filial_id = ANY(${p}::int[])`, scope.ids)
      .add((p) => `e.spent_at >= ${p}::date`, range.from)
      .add((p) => `e.spent_at <= ${p}::date`, range.to)
      .add((p) => `e.category = ${p}`, filters.category)
      .add((p) => `(tt_fold(e.category) LIKE ${p} OR tt_fold(e.note) LIKE ${p})`, likeTerm(filters.q));
    const result = await queryPaged(this.dataSource, {
      select: EXPENSE_SELECT,
      countFrom: 'SELECT COUNT(*)::int AS n FROM expenses e',
      where,
      orderBy: 'e.spent_at DESC, e.id DESC',
      paging: filters.paging ?? null,
      legacyLimit: 1000,
    });
    if (Array.isArray(result)) return result;
    const [sum] = await this.dataSource.query(
      `SELECT COALESCE(SUM(e.amount), 0)::float8 AS total FROM expenses e ${where.sql}`,
      where.params,
    );
    return { ...result, totalAmount: sum.total as number };
  }

  async createExpense(dto: CreateExpenseDto, userId: number, scope: FilialScope) {
    const rows = await this.dataSource.query(
      `INSERT INTO expenses (category, amount, spent_at, note, created_by, receipt_url, filial_id, method)
       VALUES ($1, $2, COALESCE($3::date, current_date), $4, $5, $6, $7, $8) RETURNING id`,
      [dto.category.trim(), dto.amount, dto.spentAt ?? null, dto.note?.trim() ?? '', userId, dto.receiptUrl || null, writeFilial(scope), dto.method ?? 'cash'],
    );
    const [expense] = await this.dataSource.query(`${EXPENSE_SELECT} WHERE e.id = $1`, [rows[0].id]);
    return expense;
  }

  /** Superadmin: xarajatni tahrirlash (turi, summa, sana, nimaga). */
  async updateExpense(id: number, dto: UpdateExpenseDto) {
    const rows = returnedRows(await this.dataSource.query(
      `UPDATE expenses SET category = COALESCE($2, category), amount = COALESCE($3, amount), spent_at = COALESCE($4::date, spent_at),
              note = COALESCE($5, note), method = COALESCE($6, method) WHERE id = $1 RETURNING id`,
      [id, dto.category?.trim() ?? null, dto.amount ?? null, dto.spentAt ?? null, dto.note ?? null, dto.method ?? null]));
    if (!rows[0]) throw new NotFoundException('Xarajat topilmadi.');
    const [expense] = await this.dataSource.query(`${EXPENSE_SELECT} WHERE e.id = $1`, [id]);
    return expense;
  }

  async deleteExpense(id: number) {
    const deleted = returnedRows(
      await this.dataSource.query(`DELETE FROM expenses WHERE id = $1 RETURNING id, receipt_url`, [id]),
    );
    if (!deleted[0]) throw new NotFoundException('Xarajat topilmadi.');
    await this.uploads.remove((deleted[0] as { receipt_url?: string }).receipt_url);
    return { message: 'Xarajat öçirildi.' };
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
  /** Birinchi oy summasi hali kiritilmagan a'zolar (so'nggi 90 kun) va kunlar/darslar bo'yicha taklif. */
  async debts(groupId: number | undefined, filters: { q?: string; paging?: PageParams | null }, scope: FilialScope, owner?: GroupOwner) {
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
         SELECT m.student_id, g.id AS group_id, g.name, ${MEMBER_FEE} AS monthly_fee, m.first_month_fee,
                ${MEMBER_MONTHS} AS months
         FROM group_members m
         JOIN groups g ON g.id = m.group_id
         WHERE g.is_active AND ${MEMBER_FEE} > 0
           AND g.filial_id = ANY($2::int[])
           AND ${groupOwnerSql('g', owner)}
           AND ($1::int IS NULL OR g.id = $1::int)
       ),
       owed AS (
         SELECT student_id,
                string_agg(name, ', ' ORDER BY name) AS groups,
                SUM(monthly_fee)::float8 AS monthly_total,
                -- Birinchi oy: moliyachi kiritgan summa (kiritilmagan bo'lsa to'liq oylik); ikkinchi oydan to'liq narx.
                SUM(CASE WHEN months = 0 THEN 0
                         WHEN first_month_fee IS NOT NULL THEN first_month_fee + monthly_fee * (months - 1)
                         ELSE monthly_fee * months END)::float8 AS expected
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
      [groupId ?? null, scope.ids],
    );

    const term = filters.q?.trim().toLowerCase();
    const items = rows
      .map((row) => ({
        ...row,
        monthsBehind: row.monthlyTotal > 0 ? Math.ceil(row.debt / row.monthlyTotal) : 0,
      }))
      .filter(
        (row) =>
          !term ||
          row.fullName.toLowerCase().includes(term) ||
          row.groups.toLowerCase().includes(term) ||
          [row.phone, row.parentPhone].some((phone) => phone.includes(term)),
      );
    const totals = {
      students: items.length,
      debt: items.reduce((sum, item) => sum + item.debt, 0),
    };
    if (!filters.paging) return { items, totals };
    const page: Paged<(typeof items)[number]> = paginateArray(items, filters.paging);
    return { ...page, totals };
  }

  // ---- Excel hisobot uchun ma'lumot ----

  /** Davr bo'yicha barcha to'lov va xarajatlar (sahifalashsiz, har biri 20 000 tagacha), joriy qarzlar va 12 oylik xulosa. */
  /** Xarajatlarni yuklab olish (Excel va PDF): davr, ixtiyoriy turi, filial nomi bilan; turlar bo'yicha xulosa. */
  async expenseExport(from: string | undefined, to: string | undefined, category: string | undefined, scope: FilialScope) {
    const range = this.range(from, to);
    if (range.from > range.to) throw new BadRequestException('Boşlaniş sanasi tugaş sanasidan keyin bölişi mumkin emas.');
    const cat = category?.trim() || null;
    const rows: Array<{ spentAt: string; filialName: string | null; category: string; note: string | null; method: string | null; amount: number; createdByName: string | null }> =
      await this.dataSource.query(
        `SELECT e.spent_at::text AS "spentAt", f.name AS "filialName", e.category, e.note, e.method, e.amount::float8 AS amount,
                u.full_name AS "createdByName"
           FROM expenses e LEFT JOIN users u ON u.id = e.created_by LEFT JOIN filials f ON f.id = e.filial_id
          WHERE e.spent_at >= $1::date AND e.spent_at <= $2::date AND e.filial_id = ANY($3::int[])
            AND ($4::text IS NULL OR lower(trim(e.category)) = lower($4))
          ORDER BY e.spent_at, e.id LIMIT 20000`,
        [range.from, range.to, scope.ids, cat]);
    const total = rows.reduce((s, r) => s + r.amount, 0);
    return { from: range.from, to: range.to, category: cat, rows, groups: groupExpenses(rows), total, filialCount: scope.ids.length };
  }

  async reportData(from: string | undefined, to: string | undefined, scope: FilialScope, owner?: GroupOwner) {
    const range = this.range(from, to);
    if (range.from > range.to) throw new BadRequestException('Boşlaniş sanasi tugaş sanasidan keyin bölişi mumkin emas.');
    const MAX_ROWS = 20_000;
    const payments: ReportPayment[] = await this.dataSource.query(
      `${PAYMENT_SELECT} WHERE p.paid_at >= $1::date AND p.paid_at <= $2::date AND p.filial_id = ANY($3::int[]) AND (p.group_id IS NULL OR ${groupOwnerSql('g', owner)}) ORDER BY p.paid_at, p.id LIMIT ${MAX_ROWS + 1}`,
      [range.from, range.to, scope.ids],
    );
    const expenses: ReportExpense[] = await this.dataSource.query(
      `${EXPENSE_SELECT} WHERE e.spent_at >= $1::date AND e.spent_at <= $2::date AND e.filial_id = ANY($3::int[]) ORDER BY e.spent_at, e.id LIMIT ${MAX_ROWS + 1}`,
      [range.from, range.to, scope.ids],
    );
    const debts = (await this.debts(undefined, {}, scope, owner)) as { items: ReportDebt[]; totals: { students: number; debt: number } };
    const summary = await this.summary(12, scope, owner);
    const truncated = payments.length > MAX_ROWS || expenses.length > MAX_ROWS;
    return {
      range,
      payments: payments.slice(0, MAX_ROWS),
      expenses: expenses.slice(0, MAX_ROWS),
      debts,
      summary,
      truncated,
    };
  }

  // ---- Xulosa ----

  /**
   * Oxirgi `months` oy bo'yicha tushum, xarajat va kitob buyurtmalariga
   * to'langan summa. Kitob buyurtmasi buyurtma sanasi oyiga qo'shiladi.
   */
  async summary(months: number, scope: FilialScope, owner?: GroupOwner) {
    // Kitob buyurtmalari filialga bog'lanmagan (4-bosqich): faqat hamma filial ko'rinib turganda hisobga olinadi.
    const [{ n: filialCount }] = await this.dataSource.query(`SELECT count(*)::int AS n FROM filials WHERE is_active`);
    const everyFilial = scope.ids.length >= Number(filialCount);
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
         COALESCE((SELECT SUM(p.amount) FROM payments p LEFT JOIN groups g ON g.id = p.group_id
                   WHERE p.filial_id = ANY($2::int[]) AND date_trunc('month', p.paid_at) = m
                     AND (p.group_id IS NULL OR ${groupOwnerSql('g', owner)})), 0)::float8 AS income,
         COALESCE((SELECT SUM(amount) FROM expenses
                   WHERE filial_id = ANY($2::int[]) AND date_trunc('month', spent_at) = m), 0)::float8 AS expenses,
         COALESCE((SELECT SUM(amount) FROM bf_supplier_payments
                   WHERE $3::boolean AND voided_at IS NULL AND status = 'confirmed'
                     AND date_trunc('month', paid_on) = m), 0)::float8 AS "bookSpend"
       FROM months ORDER BY m`,
      [months, scope.ids, everyFilial],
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
