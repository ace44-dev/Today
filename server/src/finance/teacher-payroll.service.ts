import { groupOwnerSql, type GroupOwner } from '../groups/group-owner.js';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import type { FilialScope } from '../filials/filial-scope.js';
import { allocatePayments, feeForPeriod, isPeriod, payStatus, shareAmount, type PayStatus } from './teacher-share.js';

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

export type PayrollStudent = { studentId: string; fullName: string; fee: number; pct: number; share: number };
export type PayrollGroup = { groupId: number; name: string; fee: number; share: number; students: PayrollStudent[] };
export type PayrollTeacher = { userId: number; fullName: string; share: number; studentCount: number; groups: PayrollGroup[] };

export type StatusStudent = { studentId: string; fullName: string; phone: string; expected: number; paid: number; status: PayStatus };
export type StatusGroup = {
  groupId: number; name: string; subject: string; teacher: string; expected: number; paid: number;
  paidCount: number; partialCount: number; unpaidCount: number; students: StatusStudent[];
};

type MemberRow = {
  groupId: number; groupName: string; subject: string; teacherId: number | null; teacherName: string | null;
  studentId: string; fullName: string; phone: string; joinedPeriod: string; fee: number; firstMonthFee: number | null; pct: number; joinedAt: string;
};

const MEMBERS = `
  SELECT g.id AS "groupId", g.name AS "groupName", g.subject, g.teacher_user_id AS "teacherId", u.full_name AS "teacherName",
         m.student_id AS "studentId", s.full_name AS "fullName", COALESCE(s.phone1, '') AS phone,
         to_char(m.joined_at AT TIME ZONE 'Asia/Tashkent', 'YYYY-MM') AS "joinedPeriod", m.joined_at::text AS "joinedAt",
         COALESCE(m.monthly_fee_override, g.monthly_fee)::float8 AS fee, m.first_month_fee::float8 AS "firstMonthFee",
         m.teacher_share_pct::float8 AS pct
  FROM group_members m
  JOIN groups g ON g.id = m.group_id
  JOIN student_intakes s ON s.id = m.student_id
  LEFT JOIN users u ON u.id = g.teacher_user_id
  WHERE g.is_active AND g.filial_id = ANY($1::int[])`;

/** O'qituvchi oyligi (guruh o'quvchilari foizi) va guruhlar bo'yicha to'lov holati. */
@Injectable()
export class TeacherPayrollService {
  constructor(private readonly dataSource: DataSource) {}

  /** Oylik: har o'quvchining kelishilgan narxi × o'qituvchi foizi (to'lagan-to'lamaganiga bog'liq emas). */
  async payroll(periodInput: string | undefined, scope: FilialScope): Promise<{ period: string; teachers: PayrollTeacher[]; total: number }> {
    const period = periodOrNow(periodInput);
    const rows: MemberRow[] = await this.dataSource.query(`${MEMBERS} AND g.teacher_user_id IS NOT NULL ORDER BY u.full_name, g.name, s.full_name`, [scope.ids]);
    const teachers = new Map<number, PayrollTeacher>();
    const groups = new Map<number, PayrollGroup>();
    for (const row of rows) {
      const fee = feeForPeriod({ joinedPeriod: row.joinedPeriod, monthlyFee: row.fee, firstMonthFee: row.firstMonthFee }, period);
      if (fee <= 0) continue;
      const teacher = teachers.get(row.teacherId!) ?? { userId: row.teacherId!, fullName: row.teacherName ?? '—', share: 0, studentCount: 0, groups: [] };
      teachers.set(row.teacherId!, teacher);
      let group = groups.get(row.groupId);
      if (!group) { group = { groupId: row.groupId, name: row.groupName, fee: 0, share: 0, students: [] }; groups.set(row.groupId, group); teacher.groups.push(group); }
      const share = shareAmount(fee, row.pct);
      group.students.push({ studentId: row.studentId, fullName: row.fullName, fee, pct: row.pct, share });
      group.fee += fee; group.share += share; teacher.share += share; teacher.studentCount += 1;
    }
    const list = [...teachers.values()].sort((a, b) => b.share - a.share);
    return { period, teachers: list, total: list.reduce((sum, teacher) => sum + teacher.share, 0) };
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
    const paidOf = new Map<string, number>(); // `${studentId}:${groupId}`
    for (const [studentId, rows] of byStudent) {
      const withFee = rows
        .map((row) => ({ row, expected: feeForPeriod({ joinedPeriod: row.joinedPeriod, monthlyFee: row.fee, firstMonthFee: row.firstMonthFee }, period) }))
        .filter((item) => item.expected > 0)
        .sort((a, b) => a.row.joinedAt.localeCompare(b.row.joinedAt));
      const mine = payments.filter((payment) => payment.studentId === studentId);
      const split = allocatePayments(withFee.map((item) => ({ groupId: item.row.groupId, expected: item.expected })), mine.map((payment) => ({ groupId: payment.groupId, amount: payment.amount })));
      for (const [groupId, paid] of split) paidOf.set(`${studentId}:${groupId}`, paid);
    }

    const groups = new Map<number, StatusGroup>();
    for (const row of members) {
      const expected = feeForPeriod({ joinedPeriod: row.joinedPeriod, monthlyFee: row.fee, firstMonthFee: row.firstMonthFee }, period);
      if (expected <= 0) continue;
      let group = groups.get(row.groupId);
      if (!group) { group = { groupId: row.groupId, name: row.groupName, subject: row.subject, teacher: row.teacherName ?? '—', expected: 0, paid: 0, paidCount: 0, partialCount: 0, unpaidCount: 0, students: [] }; groups.set(row.groupId, group); }
      const paid = paidOf.get(`${row.studentId}:${row.groupId}`) ?? 0;
      const status = payStatus(paid, expected);
      group.students.push({ studentId: row.studentId, fullName: row.fullName, phone: row.phone, expected, paid, status });
      group.expected += expected; group.paid += Math.min(paid, expected);
      if (status === 'paid') group.paidCount += 1; else if (status === 'partial') group.partialCount += 1; else group.unpaidCount += 1;
    }
    // To'lamagan o'quvchilar tepada: avval to'lamagan, keyin qisman, keyin to'lagan.
    const order: Record<PayStatus, number> = { unpaid: 0, partial: 1, paid: 2 };
    for (const group of groups.values()) group.students.sort((a, b) => order[a.status] - order[b.status] || a.fullName.localeCompare(b.fullName));
    const list = [...groups.values()].sort((a, b) => b.unpaidCount + b.partialCount - (a.unpaidCount + a.partialCount) || a.name.localeCompare(b.name));
    return { period, groups: list, expected: list.reduce((sum, g) => sum + g.expected, 0), paid: list.reduce((sum, g) => sum + g.paid, 0) };
  }
}
