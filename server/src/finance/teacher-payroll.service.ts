import { groupOwnerSql, type GroupOwner } from '../groups/group-owner.js';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import type { FilialScope } from '../filials/filial-scope.js';
import { allocatePayments, feeForPeriod, isPeriod, payStatus, shareAmount, type PayStatus } from './teacher-share.js';
import { groupEarnings, lessonShare, type EarningRow } from './teacher-earnings.js';

const currentPeriod = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Tashkent' }).slice(0, 7);

function periodOrNow(period?: string): string {
  if (period === undefined || period === '') return currentPeriod();
  if (!isPeriod(period)) throw new BadRequestException('Oy noto‘g‘ri: YYYY-OO ko‘rinishida yozing.');
  return period;
}
const nextPeriod = (period: string) => {
  const [year, month] = period.split('-').map(Number);
  return month === 12 ? `${year + 1}-01` : `${year}-${String(month + 1).padStart(2, '0')}`;
};

export type PayrollStudent = { studentId: string; fullName: string; fee: number; pct: number; share: number; perLesson: number; attended: number; missed: number };
export type PayrollGroup = { groupId: number; name: string; fee: number; share: number; students: PayrollStudent[] };
export type PayoutInfo = { amount: number; paidAt: string; paidByName: string | null };
export type PayrollTeacher = { userId: number; fullName: string; share: number; studentCount: number; attended: number; missed: number; groups: PayrollGroup[]; paid?: PayoutInfo | null };

/** `nofee`: guruhda narx qo'yilmagan, `project`: o'quvchi 2+6 da (puli Davlat loyihalari bo'limida). Ikkalasi planga kirmaydi. */
export type StatusStudent = { studentId: string; fullName: string; phone: string; expected: number; paid: number; status: PayStatus | 'nofee' | 'project' };
export type StatusGroup = {
  groupId: number; name: string; subject: string; teacher: string; expected: number; paid: number;
  paidCount: number; partialCount: number; unpaidCount: number; otherCount: number; students: StatusStudent[];
};

type MemberRow = {
  groupId: number; groupName: string; subject: string; teacherId: number | null; teacherName: string | null;
  studentId: string; fullName: string; phone: string; joinedPeriod: string; fee: number; firstMonthFee: number | null; pct: number; joinedAt: string;
  projectPeriod: string | null; projectEndPeriod: string | null; projectFromStart: boolean;
};

const MEMBERS = `
  SELECT g.id AS "groupId", g.name AS "groupName", g.subject, g.teacher_user_id AS "teacherId", u.full_name AS "teacherName",
         m.student_id AS "studentId", s.full_name AS "fullName", COALESCE(s.phone1, '') AS phone,
         to_char(m.joined_at AT TIME ZONE 'Asia/Tashkent', 'YYYY-MM') AS "joinedPeriod", m.joined_at::text AS "joinedAt",
         COALESCE(m.monthly_fee_override, g.monthly_fee)::float8 AS fee, m.first_month_fee::float8 AS "firstMonthFee",
         m.teacher_share_pct::float8 AS pct, to_char(m.project_from, 'YYYY-MM') AS "projectPeriod", to_char(m.project_to, 'YYYY-MM') AS "projectEndPeriod",
         COALESCE(m.project_from <= (m.joined_at AT TIME ZONE 'Asia/Tashkent')::date, false) AS "projectFromStart"
  FROM group_members m
  JOIN groups g ON g.id = m.group_id
  JOIN student_intakes s ON s.id = m.student_id
  LEFT JOIN users u ON u.id = g.teacher_user_id
  WHERE g.is_active AND g.filial_id = ANY($1::int[])`;

/** O'qituvchi oyligi (guruh o'quvchilari foizi) va guruhlar bo'yicha to'lov holati. */
@Injectable()
export class TeacherPayrollService {
  constructor(private readonly dataSource: DataSource) {}

  /**
   * O'qituvchilar va support oyligi (superadmin):
   * - o'qituvchi: o'quvchi kelgan har dars × (kurs narxi ÷ 12,5 × o'quvchi foizi); kelmagan kun hisoblanmaydi;
   * - support: o'zi o'tgan (yakunlangan) qoldirilgan darslar, xuddi shu formula bilan.
   * Guruhdagi hamma o'quvchi ko'rsatiladi (darsi bo'lmasa ham), foizni shu yerdan o'zgartirish uchun.
   */
  async payroll(periodInput: string | undefined, scope: FilialScope, range?: { from: string; to: string }): Promise<{ period: string; teachers: PayrollTeacher[]; total: number; supports: PayrollTeacher[]; supportTotal: number }> {
    const period = periodOrNow(periodInput);
    const rows: MemberRow[] = await this.dataSource.query(`${MEMBERS} AND g.teacher_user_id IS NOT NULL ORDER BY u.full_name, g.name, s.full_name`, [scope.ids]);
    const key = (groupId: number, studentId: string) => `${groupId}:${studentId}`;
    const att = new Map<string, { attended: number; missed: number }>();
    for (const r of await this.dataSource.query(
      `SELECT sg.admin_group_id AS "groupId", ss.intake_id::text AS "studentId",
              count(*) FILTER (WHERE e.attendance IN ('present', 'late'))::int AS attended,
              count(*) FILTER (WHERE e.attendance = 'absent')::int AS missed
         FROM lesson_journal_entries e
         JOIN lesson_plans l ON l.id = e.lesson_id
         JOIN school_groups sg ON sg.id = l.group_id
         JOIN school_students ss ON ss.id = e.student_id
         LEFT JOIN group_members pm ON pm.group_id = sg.admin_group_id AND pm.student_id = ss.intake_id
        WHERE to_char(l.lesson_date, 'YYYY-MM') = $1 AND sg.admin_group_id IS NOT NULL AND ss.intake_id IS NOT NULL
          -- 2+6 ga o'tgan kundan keyingi darslarni loyiha to'laydi (o'qituvchi ulushi loyihada)
          AND (pm.project_from IS NULL OR l.lesson_date < pm.project_from OR l.lesson_date >= pm.project_to)
          AND ($2::date IS NULL OR l.lesson_date BETWEEN $2::date AND $3::date)
        GROUP BY sg.admin_group_id, ss.intake_id`, [period, range?.from ?? null, range?.to ?? null]) as Array<{ groupId: number; studentId: string; attended: number; missed: number }>) {
      att.set(key(r.groupId, r.studentId), { attended: r.attended, missed: r.missed });
    }
    const feeOf = (row: MemberRow) => feeForPeriod({ joinedPeriod: row.joinedPeriod, monthlyFee: row.fee, firstMonthFee: row.firstMonthFee, projectPeriod: row.projectPeriod, projectEndPeriod: row.projectEndPeriod, projectFromStart: row.projectFromStart }, period);

    const teachers = new Map<number, PayrollTeacher>();
    const groups = new Map<number, PayrollGroup>();
    for (const row of rows) {
      const fee = feeOf(row);
      if (fee <= 0) continue;
      const teacher = teachers.get(row.teacherId!) ?? { userId: row.teacherId!, fullName: row.teacherName ?? '—', share: 0, studentCount: 0, attended: 0, missed: 0, groups: [] };
      teachers.set(row.teacherId!, teacher);
      let group = groups.get(row.groupId);
      if (!group) { group = { groupId: row.groupId, name: row.groupName, fee: 0, share: 0, students: [] }; groups.set(row.groupId, group); teacher.groups.push(group); }
      const { attended, missed } = att.get(key(row.groupId, row.studentId)) ?? { attended: 0, missed: 0 };
      const perLesson = lessonShare(fee, row.pct);
      const share = perLesson * attended;
      group.students.push({ studentId: row.studentId, fullName: row.fullName, fee, pct: row.pct, share, perLesson, attended, missed });
      group.fee += fee; group.share += share; teacher.share += share; teacher.studentCount += 1;
      teacher.attended += attended; teacher.missed += missed;
    }

    // Support: o'zi o'tgan qoldirilgan darslar (yakunlangan oyi bo'yicha), o'sha o'quvchi foizi bilan.
    const done: Array<{ supportId: number; supportName: string; groupId: number; groupName: string; studentId: string; fullName: string; fee: number; firstMonthFee: number | null; joinedPeriod: string; pct: number; lessons: number }> = await this.dataSource.query(
      `SELECT mk.support_teacher_id AS "supportId", su.full_name AS "supportName", g.id AS "groupId", g.name AS "groupName",
              m.student_id::text AS "studentId", si.full_name AS "fullName",
              COALESCE(m.monthly_fee_override, g.monthly_fee)::float8 AS fee, m.first_month_fee::float8 AS "firstMonthFee",
              to_char(m.joined_at AT TIME ZONE 'Asia/Tashkent', 'YYYY-MM') AS "joinedPeriod", COALESCE(m.teacher_share_pct, 40)::float8 AS pct,
              count(*)::int AS lessons
         FROM makeup_lessons mk
         JOIN users su ON su.id = mk.support_teacher_id
         JOIN lesson_plans l ON l.id = mk.lesson_id
         JOIN school_groups sg ON sg.id = l.group_id
         JOIN school_students ss ON ss.id = mk.student_id
         JOIN groups g ON g.id = sg.admin_group_id
         JOIN group_members m ON m.group_id = g.id AND m.student_id = ss.intake_id
         JOIN student_intakes si ON si.id = m.student_id
        WHERE mk.status = 'done' AND to_char(mk.completed_at AT TIME ZONE 'Asia/Tashkent', 'YYYY-MM') = $1 AND g.filial_id = ANY($2::int[])
          AND (m.project_from IS NULL OR (mk.completed_at AT TIME ZONE 'Asia/Tashkent')::date < m.project_from OR (mk.completed_at AT TIME ZONE 'Asia/Tashkent')::date >= m.project_to)
          AND ($3::date IS NULL OR (mk.completed_at AT TIME ZONE 'Asia/Tashkent')::date BETWEEN $3::date AND $4::date)
        GROUP BY mk.support_teacher_id, su.full_name, g.id, g.name, m.student_id, si.full_name, m.monthly_fee_override, g.monthly_fee, m.first_month_fee, m.joined_at, m.teacher_share_pct
        ORDER BY su.full_name, g.name, si.full_name`, [period, scope.ids, range?.from ?? null, range?.to ?? null]);
    const supports = new Map<number, PayrollTeacher>();
    const sGroups = new Map<string, PayrollGroup>();
    for (const r of done) {
      const fee = feeForPeriod({ joinedPeriod: r.joinedPeriod, monthlyFee: r.fee, firstMonthFee: r.firstMonthFee }, period) || r.fee;
      const sp = supports.get(r.supportId) ?? { userId: r.supportId, fullName: r.supportName, share: 0, studentCount: 0, attended: 0, missed: 0, groups: [] };
      supports.set(r.supportId, sp);
      const gk = `${r.supportId}:${r.groupId}`;
      let group = sGroups.get(gk);
      if (!group) { group = { groupId: r.groupId, name: r.groupName, fee: 0, share: 0, students: [] }; sGroups.set(gk, group); sp.groups.push(group); }
      const perLesson = lessonShare(fee, r.pct);
      const share = perLesson * r.lessons;
      group.students.push({ studentId: r.studentId, fullName: r.fullName, fee, pct: r.pct, share, perLesson, attended: r.lessons, missed: 0 });
      group.fee += fee; group.share += share; sp.share += share; sp.studentCount += 1; sp.attended += r.lessons;
    }

    const list = [...teachers.values()].sort((a, b) => b.share - a.share);
    const supportList = [...supports.values()].sort((a, b) => b.share - a.share);
    if (!range) {
      const paid = await this.payouts(period);
      for (const t of list) t.paid = paid.get(`teacher:${t.userId}`) ?? null;
      for (const t of supportList) t.paid = paid.get(`support:${t.userId}`) ?? null;
    }
    return {
      period, teachers: list, total: list.reduce((sum, t) => sum + t.share, 0),
      supports: supportList, supportTotal: supportList.reduce((sum, t) => sum + t.share, 0),
    };
  }

  private async payouts(period: string): Promise<Map<string, PayoutInfo>> {
    const rows: Array<{ kind: string; userId: number; amount: number; paidAt: string; paidByName: string | null }> = await this.dataSource.query(
      `SELECT p.kind, p.user_id AS "userId", p.amount::float8 AS amount, p.paid_at AS "paidAt", u.full_name AS "paidByName"
         FROM teacher_pay_payouts p LEFT JOIN users u ON u.id = p.paid_by WHERE p.period = $1`, [period]);
    return new Map(rows.map((r) => [`${r.kind}:${r.userId}`, { amount: r.amount, paidAt: r.paidAt, paidByName: r.paidByName }]));
  }

  /**
   * Oylik to'landi deb belgilash: summa serverdagi hisobdan olinadi (qo'lda kiritilmaydi), shu oy uchun bitta yozuv.
   * Qayta bosilsa summa hozirgi hisob bilan yangilanadi.
   */
  async markPaid(period: string, userId: number, kind: 'teacher' | 'support', scope: FilialScope, actorId: number) {
    if (!isPeriod(period)) throw new BadRequestException('Oy YYYY-MM körinişida bölsin.');
    const result = await this.payroll(period, scope);
    const row = (kind === 'teacher' ? result.teachers : result.supports).find((t) => t.userId === userId);
    if (!row) throw new BadRequestException('Bu oyda bu xodimga hisoblangan oylik yöq.');
    await this.dataSource.query(
      `INSERT INTO teacher_pay_payouts (period, user_id, kind, amount, paid_by) VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (period, user_id, kind) DO UPDATE SET amount = EXCLUDED.amount, paid_at = now(), paid_by = EXCLUDED.paid_by`,
      [period, userId, kind, Math.round(row.share), actorId]);
    return { ok: true, amount: Math.round(row.share) };
  }

  /** "To'landi" belgisini olib tashlash (xato bosilgan bo'lsa). */
  async unmarkPaid(period: string, userId: number, kind: 'teacher' | 'support') {
    if (!isPeriod(period)) throw new BadRequestException('Oy YYYY-MM körinişida bölsin.');
    await this.dataSource.query(`DELETE FROM teacher_pay_payouts WHERE period = $1 AND user_id = $2 AND kind = $3`, [period, userId, kind]);
    return { ok: true };
  }

  /**
   * Davr (sanadan sanagacha) bo'yicha o'qituvchilar va support oyligi jami: davr qamragan har oy shu oy formulasi bilan,
   * faqat davr ichidagi darslar sanaladi. Analitikadagi sof foyda shundan foydalanadi.
   */
  async totalBetween(from: string, to: string, scope: FilialScope): Promise<{ teachers: number; supports: number }> {
    let period = from.slice(0, 7);
    const last = to.slice(0, 7);
    let teachers = 0, supports = 0;
    for (let guard = 0; period <= last && guard < 40; guard += 1) {
      const result = await this.payroll(period, scope, { from, to });
      teachers += result.total; supports += result.supportTotal;
      period = nextPeriod(period);
    }
    return { teachers: Math.round(teachers), supports: Math.round(supports) };
  }

  /**
   * O'qituvchi yoki support teacherning shu oydagi daromadi:
   * - o'qituvchi: o'z guruhlarida o'quvchi kelgan (keldi/kechikdi) har dars × (kurs narxi ÷ 12,5 × o'quvchi foizi);
   * - support: o'zi o'tgan (yakunlangan) qoldirilgan darslar, xuddi shu formula bilan;
   * - KPI: shu oydagi KPI yozuvlari (tarix bilan).
   */
  async earnings(userId: number, role: string, periodInput?: string) {
    const period = periodOrNow(periodInput);
    const member = `
      LEFT JOIN groups g ON g.id = sg.admin_group_id
      LEFT JOIN group_members m ON m.group_id = sg.admin_group_id AND m.student_id = ss.intake_id`;
    const fee = `COALESCE(m.monthly_fee_override, g.monthly_fee, 0)::float8`;
    const select = `
      SELECT sg.admin_group_id AS "groupId", COALESCE(g.name, sg.name) AS "groupName", ss.id::text AS "studentId", ss.full_name AS "studentName",
             ${fee} AS fee, m.first_month_fee::float8 AS "firstMonthFee",
             to_char(m.joined_at AT TIME ZONE 'Asia/Tashkent', 'YYYY-MM') AS "joinedPeriod",
             COALESCE(m.teacher_share_pct, 40)::float8 AS pct`;
    const raw: Array<EarningRow & { firstMonthFee: number | null; joinedPeriod: string | null }> = role === 'support_teacher'
      ? await this.dataSource.query(
        `${select}, count(*)::int AS attended, 0 AS missed
         FROM makeup_lessons mk
         JOIN lesson_plans l ON l.id = mk.lesson_id
         JOIN school_groups sg ON sg.id = l.group_id
         JOIN school_students ss ON ss.id = mk.student_id
         ${member}
         WHERE mk.support_teacher_id = $1 AND mk.status = 'done'
           AND to_char(mk.completed_at AT TIME ZONE 'Asia/Tashkent', 'YYYY-MM') = $2
           AND (m.project_from IS NULL OR (mk.completed_at AT TIME ZONE 'Asia/Tashkent')::date < m.project_from OR (mk.completed_at AT TIME ZONE 'Asia/Tashkent')::date >= m.project_to)
         GROUP BY sg.admin_group_id, g.name, sg.name, ss.id, ss.full_name, m.monthly_fee_override, g.monthly_fee, m.first_month_fee, m.joined_at, m.teacher_share_pct
         ORDER BY "groupName", ss.full_name`, [userId, period])
      : await this.dataSource.query(
        `${select},
                count(*) FILTER (WHERE e.attendance IN ('present', 'late'))::int AS attended,
                count(*) FILTER (WHERE e.attendance = 'absent')::int AS missed
         FROM lesson_journal_entries e
         JOIN lesson_plans l ON l.id = e.lesson_id
         JOIN school_groups sg ON sg.id = l.group_id
         JOIN teachers tc ON tc.id = sg.teacher_id
         JOIN school_students ss ON ss.id = e.student_id
         ${member}
         WHERE tc.user_id = $1 AND to_char(l.lesson_date, 'YYYY-MM') = $2
           AND (m.project_from IS NULL OR l.lesson_date < m.project_from OR l.lesson_date >= m.project_to)
         GROUP BY sg.admin_group_id, g.name, sg.name, ss.id, ss.full_name, m.monthly_fee_override, g.monthly_fee, m.first_month_fee, m.joined_at, m.teacher_share_pct
         ORDER BY "groupName", ss.full_name`, [userId, period]);
    // Qo'shilgan oyda birinchi oy summasi (kelishilgan bo'lsa) olinadi.
    const rows: EarningRow[] = raw.map((r) => ({
      ...r,
      fee: r.joinedPeriod ? feeForPeriod({ joinedPeriod: r.joinedPeriod, monthlyFee: r.fee, firstMonthFee: r.firstMonthFee }, period) || r.fee : r.fee,
    }));
    const lessons = groupEarnings(rows);
    const kpi = await this.dataSource.query(
      `SELECT id, rule_key AS kind, amount::float8 AS amount, label, created_at AS "createdAt"
         FROM kpi_entries WHERE user_id = $1 AND period = $2 ORDER BY created_at DESC LIMIT 200`, [userId, period]);
    const kpiTotal = (kpi as Array<{ amount: number }>).reduce((sum, k) => sum + k.amount, 0);
    const kindKey = role === 'support_teacher' ? 'support' : 'teacher';
    const paid = (await this.payouts(period)).get(`${kindKey}:${userId}`) ?? null;
    return {
      period, role: kindKey, paid,
      lessonsTotal: lessons.total, attended: lessons.attended, missed: lessons.missed, groups: lessons.groups,
      kpiTotal, kpi, total: lessons.total + kpiTotal,
    };
  }

  /** Bir o'quvchi uchun o'qituvchi foizini o'zgartiradi (faqat superadmin). */
  async setShare(groupId: number, studentId: string, pct: number, scope: FilialScope): Promise<{ pct: number }> {
    if (!Number.isFinite(pct) || pct < 0 || pct > 100) throw new BadRequestException('Foiz 0 dan 100 gacha bo‘lishi kerak.');
    const rows = await this.dataSource.query(
      `UPDATE group_members m SET teacher_share_pct = $3
       FROM groups g WHERE g.id = m.group_id AND m.group_id = $1 AND m.student_id = $2 AND g.filial_id = ANY($4::int[])
       RETURNING m.teacher_share_pct::float8 AS pct`,
      [groupId, studentId, Math.round(pct * 100) / 100, scope.ids]);
    if (!rows.length) throw new NotFoundException('Bu guruhda bunday o‘quvchi yo‘q.');
    return { pct: rows[0].pct };
  }

  /** Guruhlar bo'yicha shu oy kim to'lagan, kim to'lamagan (kelishilgan narxga nisbatan). */
  async groupStatus(periodInput: string | undefined, scope: FilialScope, owner?: GroupOwner, extraDays = 0): Promise<{ period: string; groups: StatusGroup[]; expected: number; paid: number }> {
    const period = periodOrNow(periodInput);
    const members: MemberRow[] = await this.dataSource.query(`${MEMBERS} AND ${groupOwnerSql('g', owner)} ORDER BY g.name, s.full_name`, [scope.ids]);
    const payments: { studentId: string; groupId: number | null; amount: number }[] = await this.dataSource.query(
      `SELECT student_id AS "studentId", group_id AS "groupId", amount::float8 AS amount FROM payments
       WHERE paid_at >= $1::date AND paid_at < ($2::date + $4::int) AND filial_id = ANY($3::int[])`,
      [`${period}-01`, `${nextPeriod(period)}-01`, scope.ids, Math.max(0, Math.trunc(extraDays))]);

    const byStudent = new Map<string, MemberRow[]>();
    for (const row of members) byStudent.set(row.studentId, [...(byStudent.get(row.studentId) ?? []), row]);
    // To'lov kutilmaydigan o'quvchilar ham ro'yxatda turadi: moliyachi o'ziga biriktirilganlarning hammasini ko'radi.
    const projectIds = new Set<string>((await this.dataSource.query(
      `SELECT student_id::text AS id FROM project_students WHERE status = 'active' AND student_id IS NOT NULL`,
    )).map((r: { id: string }) => r.id));
    const rawPaid = new Map<string, number>();
    for (const payment of payments) {
      const key = `${payment.studentId}:${payment.groupId}`;
      rawPaid.set(key, (rawPaid.get(key) ?? 0) + payment.amount);
    }
    const paidOf = new Map<string, number>(); // `${studentId}:${groupId}`
    for (const [studentId, rows] of byStudent) {
      const withFee = rows
        .map((row) => ({ row, expected: feeForPeriod({ joinedPeriod: row.joinedPeriod, monthlyFee: row.fee, firstMonthFee: row.firstMonthFee, projectPeriod: row.projectPeriod, projectEndPeriod: row.projectEndPeriod, projectFromStart: row.projectFromStart }, period) }))
        .filter((item) => item.expected > 0)
        .sort((a, b) => a.row.joinedAt.localeCompare(b.row.joinedAt));
      const mine = payments.filter((payment) => payment.studentId === studentId);
      const split = allocatePayments(withFee.map((item) => ({ groupId: item.row.groupId, expected: item.expected })), mine.map((payment) => ({ groupId: payment.groupId, amount: payment.amount })));
      for (const [groupId, paid] of split) paidOf.set(`${studentId}:${groupId}`, paid);
    }

    const groups = new Map<number, StatusGroup>();
    for (const row of members) {
      const expected = feeForPeriod({ joinedPeriod: row.joinedPeriod, monthlyFee: row.fee, firstMonthFee: row.firstMonthFee, projectPeriod: row.projectPeriod, projectEndPeriod: row.projectEndPeriod, projectFromStart: row.projectFromStart }, period);
      let group = groups.get(row.groupId);
      if (!group) { group = { groupId: row.groupId, name: row.groupName, subject: row.subject, teacher: row.teacherName ?? '—', expected: 0, paid: 0, paidCount: 0, partialCount: 0, unpaidCount: 0, otherCount: 0, students: [] }; groups.set(row.groupId, group); }
      if (expected <= 0) {
        group.students.push({ studentId: row.studentId, fullName: row.fullName, phone: row.phone, expected: 0,
          paid: rawPaid.get(`${row.studentId}:${row.groupId}`) ?? 0, status: projectIds.has(row.studentId) ? 'project' : 'nofee' });
        group.otherCount += 1;
        continue;
      }
      const paid = paidOf.get(`${row.studentId}:${row.groupId}`) ?? 0;
      const status = payStatus(paid, expected);
      group.students.push({ studentId: row.studentId, fullName: row.fullName, phone: row.phone, expected, paid, status });
      group.expected += expected; group.paid += Math.min(paid, expected);
      if (status === 'paid') group.paidCount += 1; else if (status === 'partial') group.partialCount += 1; else group.unpaidCount += 1;
    }
    // To'lamagan o'quvchilar tepada: avval to'lamagan, keyin qisman, keyin to'lagan.
    const order: Record<StatusStudent['status'], number> = { unpaid: 0, partial: 1, paid: 2, project: 3, nofee: 4 };
    for (const group of groups.values()) group.students.sort((a, b) => order[a.status] - order[b.status] || a.fullName.localeCompare(b.fullName));
    const list = [...groups.values()].sort((a, b) => b.unpaidCount + b.partialCount - (a.unpaidCount + a.partialCount) || a.name.localeCompare(b.name));
    return { period, groups: list, expected: list.reduce((sum, g) => sum + g.expected, 0), paid: list.reduce((sum, g) => sum + g.paid, 0) };
  }
}
