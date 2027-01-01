import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { writeFilial } from '../filials/current-filial.js';
import type { FilialScope } from '../filials/filial-scope.js';
import { awardKpi } from '../kpi/kpi-rules.js';
import { returnedRows } from '../common/returned-rows.js';
import { centerSplit, ledger, netAmount, periods, studentPartInMonth, teacherEarning, type LedgerPayment, type LedgerRow } from './project-logic.js';
import type { AttendanceDto, LeaveDto, PayoutDto, ProjectDto, ProjectPaymentDto, ProjectStudentDto, UpdateProjectStudentDto } from './projects.dto.js';
import { likeTerm } from '../common/pagination.js';

type ProjectRow = {
  id: number; name: string; kind: string; selfMonths: number; stateMonths: number; stateMonthlyDefault: number;
  deductionPct: number; teacherPct: number; minAttendancePct: number; isActive: boolean;
};
type StudentRow = {
  id: number; projectId: number; filialId: number; fullName: string; phone: string | null; birthDate: string | null; subject: string | null;
  teacherUserId: number | null; teacherName: string | null; startDate: string; coursePrice: number; stateMonthly: number;
  status: 'active' | 'finished' | 'left'; leftAt: string | null; leftNote: string | null; note: string | null; createdAt: string;
  studentId: string | null; groupId: number | null; groupName: string | null; settledBefore: string | null;
};
type PaymentRow = LedgerPayment & { id: number; studentId: number; note: string | null; createdByName: string | null; createdAt: string; voidedAt: string | null; voidReason: string | null };

const PROJECT_SELECT = `SELECT id, name, kind, self_months AS "selfMonths", state_months AS "stateMonths",
  state_monthly_default::float8 AS "stateMonthlyDefault", deduction_pct::float8 AS "deductionPct", teacher_pct::float8 AS "teacherPct",
  min_attendance_pct::float8 AS "minAttendancePct", is_active AS "isActive" FROM projects`;

const STUDENT_SELECT = `SELECT s.id, s.project_id AS "projectId", s.filial_id AS "filialId", s.full_name AS "fullName", s.phone,
  s.birth_date::text AS "birthDate", s.subject, s.teacher_user_id AS "teacherUserId", t.full_name AS "teacherName",
  s.start_date::text AS "startDate", s.course_price::float8 AS "coursePrice", s.state_monthly::float8 AS "stateMonthly",
  s.status, s.left_at::text AS "leftAt", s.left_note AS "leftNote", s.note, s.created_at AS "createdAt",
  s.student_id AS "studentId", s.group_id AS "groupId", lg.name AS "groupName", s.settled_before::text AS "settledBefore"
  FROM project_students s LEFT JOIN users t ON t.id = s.teacher_user_id LEFT JOIN groups lg ON lg.id = s.group_id`;

/** Toshkent bo'yicha bugungi sana. */
export const todayIso = () => new Date(Date.now() + 5 * 3600_000).toISOString().slice(0, 10);

/**
 * 2+6 davomati alohida olinmaydi: o'qituvchi (kechiksa menejer) guruh jurnalida belgilagani olinadi. Jurnalda yo'q kun
 * (guruhsiz o'quvchi yoki dars yozilmagan) uchungina menejer qo'lda belgilagani hisoblanadi. Bir kunda bir nechta dars
 * bo'lsa, birortasiga kelgani — keldi.
 */
const ATTENDANCE_SRC = `(
  SELECT DISTINCT ON (x.project_student_id, x.day) x.project_student_id, x.day, x.present, x.source
    FROM (
      SELECT ps.id AS project_student_id, l.lesson_date AS day, (j.attendance <> 'absent') AS present, 'journal'::text AS source, 0 AS prio
        FROM project_students ps
        JOIN school_groups sg ON sg.admin_group_id = ps.group_id
        JOIN school_students ss ON ss.group_id = sg.id AND ss.intake_id = ps.student_id
        JOIN lesson_plans l ON l.group_id = sg.id
        JOIN lesson_journal_entries j ON j.lesson_id = l.id AND j.student_id = ss.id
       WHERE j.attendance IS NOT NULL
      UNION ALL
      SELECT project_student_id, day, present, 'manual'::text, 1 FROM project_attendance
    ) x
   ORDER BY x.project_student_id, x.day, x.prio, x.present DESC)`;

@Injectable()
export class ProjectsService {
  constructor(private readonly db: DataSource) {}

  // ---------- Loyihalar ----------
  listProjects(): Promise<ProjectRow[]> {
    return this.db.query(`${PROJECT_SELECT} ORDER BY is_active DESC, id`);
  }

  private async project(id: number): Promise<ProjectRow> {
    const [row] = await this.db.query(`${PROJECT_SELECT} WHERE id = $1`, [id]);
    if (!row) throw new NotFoundException('Loyiha topilmadi.');
    return row;
  }

  async saveProject(dto: ProjectDto, id?: number) {
    const params = [dto.name.trim(), dto.kind, dto.selfMonths, dto.stateMonths, dto.stateMonthlyDefault, dto.deductionPct, dto.teacherPct, dto.minAttendancePct, dto.isActive ?? true];
    try {
      if (!id) {
        const [row] = await this.db.query(
          `INSERT INTO projects (name, kind, self_months, state_months, state_monthly_default, deduction_pct, teacher_pct, min_attendance_pct, is_active)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`, params);
        return this.project(row.id);
      }
      const rows = returnedRows(await this.db.query(
        `UPDATE projects SET name=$1, kind=$2, self_months=$3, state_months=$4, state_monthly_default=$5, deduction_pct=$6, teacher_pct=$7,
                min_attendance_pct=$8, is_active=$9 WHERE id=$10 RETURNING id`, [...params, id]));
      if (!rows.length) throw new NotFoundException('Loyiha topilmadi.');
      return this.project(id);
    } catch (error) {
      if ((error as { code?: string }).code === '23505') throw new ConflictException('Bu nomli loyiha bor.');
      throw error;
    }
  }

  // ---------- O'quvchilar ----------
  private async student(id: number, scope: FilialScope): Promise<StudentRow> {
    const [row] = await this.db.query(`${STUDENT_SELECT} WHERE s.id = $1 AND s.filial_id = ANY($2::int[])`, [id, scope.ids]);
    if (!row) throw new NotFoundException('Loyiha o‘quvçisi topilmadi.');
    return row;
  }

  private async checkTeacher(teacherUserId: number | null | undefined, filialId: number) {
    if (!teacherUserId) return;
    const [row] = await this.db.query(`SELECT 1 FROM users WHERE id = $1 AND role = 'teacher' AND is_active AND filial_id = $2`, [teacherUserId, filialId]);
    if (!row) throw new BadRequestException('O‘qituvçi shu filialda topilmadi.');
  }

  teachers(scope: FilialScope) {
    return this.db.query(`SELECT id, full_name AS "fullName" FROM users WHERE role = 'teacher' AND is_active AND filial_id = ANY($1::int[]) ORDER BY full_name`, [scope.ids]);
  }

  /**
   * Loyihaga o'tkazish mumkin bo'lgan o'quvchilar: shu filialdagi faol guruhda oddiy kursda o'qiyotganlar
   * (ism yoki telefon bo'yicha). Bir o'quvchi bir nechta guruhda bo'lsa, har guruhi alohida qator.
   */
  candidates(scope: FilialScope, q: string) {
    const text = q.trim();
    if (text.length < 2) return [];
    const digits = text.replace(/\D/g, '');
    return this.db.query(
      `SELECT s.id AS "studentId", g.id AS "groupId", s.full_name AS "fullName", s.phone1 AS phone, s.birth_date::text AS "birthDate",
              g.name AS "groupName", g.subject, g.teacher_user_id AS "teacherUserId", COALESCE(m.monthly_fee_override, g.monthly_fee)::float8 AS fee,
              (m.joined_at AT TIME ZONE 'Asia/Tashkent')::date::text AS "joinedAt"
         FROM group_members m JOIN groups g ON g.id = m.group_id JOIN student_intakes s ON s.id = m.student_id
        WHERE g.is_active AND g.filial_id = ANY($1::int[]) AND m.project_from IS NULL
          AND (tt_fold(s.full_name) LIKE $2 OR ($3 <> '' AND regexp_replace(COALESCE(s.phone1, ''), '\D', '', 'g') LIKE $4))
        ORDER BY s.full_name, g.name LIMIT 20`,
      [scope.ids, likeTerm(text), digits.length >= 4 ? digits : '', `%${digits}%`],
    );
  }

  async createStudent(dto: ProjectStudentDto, userId: number, scope: FilialScope) {
    const filialId = writeFilial(scope);
    const project = await this.project(dto.projectId);
    if (!project.isActive) throw new BadRequestException('Bu loyiha yopilgan.');
    if (dto.startDate > todayIso()) throw new BadRequestException('Boşlanish sanasi kelajakda bölişi mumkin emas.');
    await this.checkTeacher(dto.teacherUserId, filialId);
    // Markazdagi o'quvchini o'tkazish: shu kundan oddiy guruh to'lovi to'xtaydi, o'qishni o'z guruhida davom ettiradi.
    if (dto.studentId || dto.groupId) {
      if (!dto.studentId || !dto.groupId) throw new BadRequestException('Öquvçi va uning guruhini tanlang.');
      const [member] = await this.db.query(
        `SELECT (m.joined_at AT TIME ZONE 'Asia/Tashkent')::date::text AS "joinedAt", m.project_from AS "projectFrom"
           FROM group_members m JOIN groups g ON g.id = m.group_id
          WHERE m.group_id = $1 AND m.student_id = $2 AND g.filial_id = $3`, [dto.groupId, dto.studentId, filialId]);
      if (!member) throw new NotFoundException('Öquvçi bu filialdagi guruhda topilmadi.');
      if (member.projectFrom) throw new ConflictException('Bu öquvçi şu guruhdan allaqaçon loyihaga ötkazilgan.');
      if (dto.startDate < member.joinedAt) throw new BadRequestException('Loyihaga ötgan kun guruhga qöşilgan kundan oldin bölişi mumkin emas.');
    }
    return this.db.transaction(async (m) => {
      const [row] = await m.query(
        `INSERT INTO project_students (project_id, filial_id, full_name, phone, birth_date, subject, teacher_user_id, start_date, course_price, state_monthly, note, created_by, student_id, group_id)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING id`,
        [project.id, filialId, dto.fullName.trim(), dto.phone?.trim() || null, dto.birthDate || null, dto.subject?.trim() || null,
          dto.teacherUserId ?? null, dto.startDate, dto.coursePrice, dto.stateMonthly, dto.note?.trim() || null, userId,
          dto.studentId ?? null, dto.groupId ?? null]);
      if (dto.studentId) {
        await m.query(`UPDATE group_members SET project_from = $3 WHERE group_id = $1 AND student_id = $2`, [dto.groupId, dto.studentId, dto.startDate]);
      }
      await awardKpi(m, { userId, ruleKey: 'project_enrolled', refType: 'project_student', refId: row.id, label: `Loyiha (${project.name}): ${dto.fullName.trim()}` });
      return { id: row.id };
    });
  }

  async updateStudent(id: number, dto: UpdateProjectStudentDto, scope: FilialScope) {
    const current = await this.student(id, scope);
    if (dto.teacherUserId !== undefined) await this.checkTeacher(dto.teacherUserId, current.filialId);
    if (dto.startDate && dto.startDate > todayIso()) throw new BadRequestException('Boşlanish sanasi kelajakda bölişi mumkin emas.');
    if (dto.startDate && current.leftAt && dto.startDate > current.leftAt) throw new BadRequestException('Boşlanish sanasi ketgan kundan keyin bölişi mumkin emas.');
    if (dto.startDate && current.studentId && current.groupId) {
      await this.db.query(`UPDATE group_members SET project_from = $3 WHERE group_id = $1 AND student_id = $2`, [current.groupId, current.studentId, dto.startDate]);
    }
    await this.db.query(
      `UPDATE project_students SET
         full_name = COALESCE($2, full_name), phone = CASE WHEN $3::boolean THEN $4 ELSE phone END,
         birth_date = CASE WHEN $5::boolean THEN $6::date ELSE birth_date END, subject = CASE WHEN $7::boolean THEN $8 ELSE subject END,
         teacher_user_id = CASE WHEN $9::boolean THEN $10::int ELSE teacher_user_id END,
         course_price = COALESCE($11, course_price), state_monthly = COALESCE($12, state_monthly),
         note = CASE WHEN $13::boolean THEN $14 ELSE note END, start_date = COALESCE($15::date, start_date), updated_at = now()
       WHERE id = $1`,
      [id, dto.fullName?.trim() || null, dto.phone !== undefined, dto.phone?.trim() || null, dto.birthDate !== undefined, dto.birthDate || null,
        dto.subject !== undefined, dto.subject?.trim() || null, dto.teacherUserId !== undefined, dto.teacherUserId ?? null,
        dto.coursePrice ?? null, dto.stateMonthly ?? null, dto.note !== undefined, dto.note?.trim() || null, dto.startDate ?? null]);
    return this.studentDetail(id, scope);
  }

  async leave(id: number, dto: LeaveDto, scope: FilialScope) {
    const s = await this.student(id, scope);
    if (s.status === 'left') throw new BadRequestException('O‘quvçi allaqaçon ketgan.');
    if (dto.date < s.startDate || dto.date > todayIso()) throw new BadRequestException('Ketgan sana boşlanişdan oldin yoki kelajakda bölişi mumkin emas.');
    if (dto.continueRegular && !(s.studentId && s.groupId)) throw new BadRequestException('Bu öquvçi markazdagi guruhdan ötkazilmagan.');
    await this.db.transaction(async (m) => {
      await m.query(`UPDATE project_students SET status = 'left', left_at = $2, left_note = $3, updated_at = now() WHERE id = $1`, [id, dto.date, dto.note.trim()]);
      // O'z guruhida oddiy kursda davom etadi: shu kun (oyidan) oddiy to'lov qayta hisoblanadi.
      if (dto.continueRegular) await m.query(`UPDATE group_members SET project_to = $3 WHERE group_id = $1 AND student_id = $2`, [s.groupId, s.studentId, dto.date]);
    });
    return this.studentDetail(id, scope);
  }

  async restore(id: number, scope: FilialScope) {
    const s = await this.student(id, scope);
    await this.db.transaction(async (m) => {
      await m.query(`UPDATE project_students SET status = 'active', left_at = NULL, left_note = NULL, updated_at = now() WHERE id = $1`, [id]);
      // Loyihaga qaytdi: oddiy kurs hisobi yana to'xtaydi.
      if (s.studentId && s.groupId) await m.query(`UPDATE group_members SET project_to = NULL WHERE group_id = $1 AND student_id = $2`, [s.groupId, s.studentId]);
    });
    return this.studentDetail(id, scope);
  }

  // ---------- Hisob ----------
  /**
   * Moliyachi oylik plani uchun 2+6 o'quvchi qismi: shu oyda boshlangan davrlarda o'quvchi to'laydigan pul va undan tushgani.
   * `ownerSql` — o'quvchi guruhi (`lg`) bo'yicha moliyachi egaligi sharti (groupOwnerSql('lg', owner)).
   */
  async studentPlan(period: string, filialIds: number[], ownerSql = 'TRUE'): Promise<{ expected: number; paid: number }> {
    const students: StudentRow[] = await this.db.query(`${STUDENT_SELECT} WHERE s.filial_id = ANY($1::int[]) AND ${ownerSql}`, [filialIds]);
    const total = { expected: 0, paid: 0 };
    for (const { rows } of (await this.ledgers(students)).values()) {
      const part = studentPartInMonth(rows, period);
      total.expected += part.expected;
      total.paid += part.paid;
    }
    return total;
  }

  /** Tanlangan o'quvchilar hisobini bitta so'rov to'plamida yig'adi. */
  private async ledgers(students: StudentRow[]) {
    if (!students.length) return new Map<number, { student: StudentRow; project: ProjectRow; rows: LedgerRow[] }>();
    const ids = students.map((s) => s.id);
    const [projects, payments, attendance] = await Promise.all([
      this.listProjects(),
      this.db.query(`SELECT project_student_id AS "studentId", kind, period_no AS "periodNo", method, amount::float8 AS amount,
                            deduction_pct::float8 AS "deductionPct", paid_on::text AS "paidOn"
                     FROM project_payments WHERE voided_at IS NULL AND project_student_id = ANY($1::int[])`, [ids]),
      this.db.query(`SELECT project_student_id AS "studentId", day::text AS day, present FROM ${ATTENDANCE_SRC} a WHERE project_student_id = ANY($1::int[])`, [ids]),
    ]);
    const byProject = new Map<number, ProjectRow>(projects.map((p: ProjectRow) => [p.id, p]));
    const today = todayIso();
    const out = new Map<number, { student: StudentRow; project: ProjectRow; rows: LedgerRow[] }>();
    for (const s of students) {
      const project = byProject.get(s.projectId)!;
      const rows = ledger({
        start: s.startDate, selfMonths: project.selfMonths, stateMonths: project.stateMonths, coursePrice: s.coursePrice, stateMonthly: s.stateMonthly,
        minAttendancePct: project.minAttendancePct, teacherPct: project.teacherPct, today, leftAt: s.leftAt, settledBefore: s.settledBefore,
        payments: payments.filter((p: { studentId: number }) => p.studentId === s.id),
        attendance: attendance.filter((a: { studentId: number }) => a.studentId === s.id),
      });
      out.set(s.id, { student: s, project, rows });
    }
    return out;
  }

  private phase(s: StudentRow, rows: LedgerRow[], today = todayIso()) {
    if (s.status === 'left') return 'left';
    const now = rows.find((r) => r.from <= today && today <= r.to);
    if (!now) return rows.length && today > rows[rows.length - 1].to ? 'finished' : 'self';
    return now.kind;
  }

  /** O'quvchidan hozirgacha kutilayotgan, lekin tushmagan pul (boshlangan davrlar bo'yicha). */
  private owedByStudent(rows: LedgerRow[], today = todayIso()) {
    return rows.filter((r) => r.from <= today).reduce((sum, r) => sum + Math.max(0, (r.kind === 'self' ? r.due : r.expectedDiff) - (r.kind === 'self' ? r.received : r.receivedDiff)), 0);
  }

  /** Davlatdan kutilayotgan pul (tugagan davlat davrlari). */
  private owedByState(rows: LedgerRow[]) {
    return rows.filter((r) => r.kind === 'state' && r.ended).reduce((sum, r) => sum + Math.max(0, r.expectedState - r.receivedState), 0);
  }

  async listStudents(scope: FilialScope, query: { projectId?: number; status?: string; q?: string }) {
    const where = ['s.filial_id = ANY($1::int[])'];
    const params: unknown[] = [scope.ids];
    if (query.projectId) { params.push(query.projectId); where.push(`s.project_id = $${params.length}`); }
    if (query.status === 'left') where.push(`s.status = 'left'`);
    else if (query.status !== 'all') where.push(`s.status <> 'left'`);
    if (query.q?.trim()) { params.push(likeTerm(query.q)); where.push(`(tt_fold(s.full_name) LIKE $${params.length} OR s.phone LIKE $${params.length})`); }
    const students: StudentRow[] = await this.db.query(`${STUDENT_SELECT} WHERE ${where.join(' AND ')} ORDER BY s.start_date DESC, s.id DESC LIMIT 1000`, params);
    const all = await this.ledgers(students);
    const today = todayIso();
    return students.map((s) => {
      const { rows, project } = all.get(s.id)!;
      const current = rows.find((r) => r.from <= today && today <= r.to) ?? null;
      return {
        ...s, projectName: project.name, phase: this.phase(s, rows, today), periodNo: current?.no ?? null, periodsTotal: rows.length,
        attendancePct: current?.attendancePct ?? null, minAttendancePct: project.minAttendancePct,
        owedByStudent: this.owedByStudent(rows, today), owedByState: this.owedByState(rows),
        received: rows.reduce((sum, r) => sum + r.received, 0),
      };
    });
  }

  async studentDetail(id: number, scope: FilialScope) {
    const s = await this.student(id, scope);
    const { rows, project } = (await this.ledgers([s])).get(id)!;
    const payments: PaymentRow[] = await this.db.query(
      `SELECT p.id, p.kind, p.period_no AS "periodNo", p.method, p.amount::float8 AS amount, p.deduction_pct::float8 AS "deductionPct",
              p.paid_on::text AS "paidOn", p.note, u.full_name AS "createdByName", p.created_at AS "createdAt", p.voided_at AS "voidedAt", p.void_reason AS "voidReason"
       FROM project_payments p LEFT JOIN users u ON u.id = p.created_by WHERE p.project_student_id = $1 ORDER BY p.paid_on DESC, p.id DESC`, [id]);
    const attendance = await this.db.query(`SELECT day::text AS day, present, source FROM ${ATTENDANCE_SRC} a WHERE project_student_id = $1 ORDER BY day DESC LIMIT 400`, [id]);
    return {
      student: { ...s, projectName: project.name, phase: this.phase(s, rows) }, project, periods: rows,
      payments: payments.map((p) => ({ ...p, net: netAmount(p.amount, p.method, p.deductionPct) })), attendance,
      totals: { owedByStudent: this.owedByStudent(rows), owedByState: this.owedByState(rows), received: rows.reduce((a, r) => a + r.received, 0), teacher: rows.reduce((a, r) => a + r.teacher, 0) },
    };
  }

  // ---------- Davomat ----------
  async attendanceDay(scope: FilialScope, day: string, projectId?: number) {
    const params: unknown[] = [scope.ids, day];
    let extra = '';
    if (projectId) { params.push(projectId); extra = ` AND s.project_id = $3`; }
    return this.db.query(
      `SELECT s.id, s.full_name AS "fullName", s.subject, t.full_name AS "teacherName", p.name AS "projectName", a.present, a.source
       FROM project_students s JOIN projects p ON p.id = s.project_id LEFT JOIN users t ON t.id = s.teacher_user_id
       LEFT JOIN ${ATTENDANCE_SRC} a ON a.project_student_id = s.id AND a.day = $2::date
       WHERE s.filial_id = ANY($1::int[]) AND s.start_date <= $2::date AND (s.status <> 'left' OR s.left_at >= $2::date)
         AND $2::date < (s.start_date + make_interval(months => p.self_months + p.state_months))::date${extra}
       ORDER BY s.full_name`, params);
  }

  async markAttendance(dto: AttendanceDto, userId: number, scope: FilialScope) {
    if (dto.day > todayIso()) throw new BadRequestException('Kelajak kun uçun davomat olinmaydi.');
    const rows: { id: number; source: string | null }[] = await this.attendanceDay(scope, dto.day);
    const allowed = new Set(rows.map((r) => r.id));
    const bad = dto.marks.find((m) => !allowed.has(m.studentId));
    if (bad) throw new BadRequestException('Röyxatda yöq yoki bu kunda öqimagan öquvçi bor.');
    // Guruh jurnalida belgilangani o'zgarmaydi: uni o'qituvchi yoki menejer jurnalda tuzatadi.
    const journal = new Set(rows.filter((r) => r.source === 'journal').map((r) => r.id));
    dto.marks = dto.marks.filter((m) => !journal.has(m.studentId));
    await this.db.transaction(async (m) => {
      for (const mark of dto.marks) {
        await m.query(
          `INSERT INTO project_attendance (project_student_id, day, present, marked_by) VALUES ($1, $2, $3, $4)
           ON CONFLICT (project_student_id, day) DO UPDATE SET present = EXCLUDED.present, marked_by = EXCLUDED.marked_by, marked_at = now()`,
          [mark.studentId, dto.day, mark.present, userId]);
      }
    });
    return { saved: dto.marks.length };
  }

  // ---------- To'lovlar ----------
  async addPayment(dto: ProjectPaymentDto, userId: number, scope: FilialScope) {
    const s = await this.student(dto.studentId, scope);
    const project = await this.project(s.projectId);
    if (dto.paidOn > todayIso()) throw new BadRequestException('Tölov sanasi kelajakda bölişi mumkin emas.');
    const list = periods(s.startDate, project.selfMonths, project.stateMonths);
    let periodNo: number | null = null;
    if (dto.kind === 'self') {
      if (!project.selfMonths) throw new BadRequestException('Bu loyihada öquvçi özi tölaydigan oy yöq.');
    } else {
      const period = list.find((p) => p.no === dto.periodNo && p.kind === 'state');
      if (!period) throw new BadRequestException('Davlat davri (oy) tanlanmagan yoki notögri.');
      if (dto.kind === 'state' && dto.method !== 'bank') throw new BadRequestException('Davlat puli faqat bank orqali keladi.');
      periodNo = period.no;
    }
    const [row] = await this.db.query(
      `INSERT INTO project_payments (project_student_id, period_no, kind, method, amount, deduction_pct, paid_on, note, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`,
      [s.id, periodNo, dto.kind, dto.method, dto.amount, dto.method === 'bank' ? project.deductionPct : 0, dto.paidOn, dto.note?.trim() || null, userId]);
    return { id: row.id };
  }

  async voidPayment(id: number, reason: string, userId: number, scope: FilialScope) {
    const rows = returnedRows(await this.db.query(
      `UPDATE project_payments p SET voided_at = now(), voided_by = $2, void_reason = $3
       FROM project_students s WHERE p.id = $1 AND s.id = p.project_student_id AND s.filial_id = ANY($4::int[]) AND p.voided_at IS NULL RETURNING p.id`,
      [id, userId, reason.trim(), scope.ids]));
    if (!rows.length) throw new NotFoundException('Tölov topilmadi yoki allaqaçon bekor qilingan.');
    return { ok: true };
  }

  // ---------- Sverka va jamlanma ----------
  private async scopedStudents(scope: FilialScope, projectId?: number): Promise<StudentRow[]> {
    const params: unknown[] = [scope.ids];
    let extra = '';
    if (projectId) { params.push(projectId); extra = ' AND s.project_id = $2'; }
    return this.db.query(`${STUDENT_SELECT} WHERE s.filial_id = ANY($1::int[])${extra}`, params);
  }

  /** Oy bo'yicha sverka: shu oyda tugaydigan davrlar, kutilgan va tushgan pul. */
  async sverka(scope: FilialScope, month: string, projectId?: number) {
    const all = await this.ledgers(await this.scopedStudents(scope, projectId));
    const rows: Array<Record<string, unknown>> = [];
    for (const { student, project, rows: list } of all.values()) {
      for (const r of list) {
        if (r.to.slice(0, 7) !== month || r.settled) continue;
        rows.push({
          studentId: student.id, fullName: student.fullName, projectName: project.name, teacherName: student.teacherName,
          no: r.no, kind: r.kind, from: r.from, to: r.to, attendancePct: r.attendancePct, minAttendancePct: project.minAttendancePct,
          expectedState: r.expectedState, receivedState: r.receivedState, expectedDiff: r.expectedDiff, receivedDiff: r.receivedDiff,
          due: r.due, received: r.received,
          gap: r.kind === 'self' ? Math.max(0, r.due - r.received) : Math.max(0, r.expectedState - r.receivedState) + Math.max(0, r.expectedDiff - r.receivedDiff),
        });
      }
    }
    rows.sort((a, b) => String(a.fullName).localeCompare(String(b.fullName)));
    const sum = (k: string) => rows.reduce((acc, r) => acc + Number(r[k] ?? 0), 0);
    return { month, rows, totals: { expectedState: sum('expectedState'), receivedState: sum('receivedState'), expectedDiff: sum('expectedDiff'), receivedDiff: sum('receivedDiff'), due: sum('due'), received: sum('received'), gap: sum('gap') } };
  }

  /** Pul qayerga ketgani. Oy ko'rsatkichlari shu oyda tushgan pul bo'yicha; "jami" butun davr bo'yicha (markaz ulushi hech qachon manfiy emas). */
  async summary(scope: FilialScope, month: string) {
    const students = await this.scopedStudents(scope);
    const all = await this.ledgers(students);
    const ids = students.map((s) => s.id);
    const payments: Array<{ amount: number; method: 'bank' | 'cash'; deductionPct: number; paidOn: string; kind: string }> = ids.length
      ? await this.db.query(`SELECT amount::float8 AS amount, method, deduction_pct::float8 AS "deductionPct", paid_on::text AS "paidOn", kind
                             FROM project_payments WHERE voided_at IS NULL AND project_student_id = ANY($1::int[])`, [ids]) : [];
    const pack = (list: typeof payments) => {
      const gross = list.reduce((a, p) => a + p.amount, 0);
      const net = list.reduce((a, p) => a + netAmount(p.amount, p.method, p.deductionPct), 0);
      return { gross, net, deductions: gross - net, fromStudents: list.filter((p) => p.kind !== 'state').reduce((a, p) => a + p.amount, 0), fromState: list.filter((p) => p.kind === 'state').reduce((a, p) => a + p.amount, 0) };
    };
    const monthPack = pack(payments.filter((p) => p.paidOn.slice(0, 7) === month));
    const totalPack = pack(payments);
    let teacherMonth = 0, teacherTotal = 0, owedByStudents = 0, owedByState = 0, active = 0;
    for (const { student, rows } of all.values()) {
      for (const r of rows) { teacherTotal += r.teacher; if (r.teacherMonth === month) teacherMonth += r.teacher; }
      owedByStudents += this.owedByStudent(rows);
      owedByState += this.owedByState(rows);
      if (student.status !== 'left' && this.phase(student, rows) !== 'finished') active += 1;
    }
    return {
      month, active, owedByStudents, owedByState,
      monthly: { ...monthPack, teacher: teacherMonth },
      total: { ...totalPack, ...centerSplit({ gross: totalPack.gross, net: totalPack.net, teacher: teacherTotal }) },
    };
  }

  // ---------- O'qituvchi ulushi ----------
  /**
   * O'qituvchi ulushi: `earned` — shu oyda pul tushib hisoblangani (berilgani ayirilsa `left` hozir beriladi);
   * `later` — davr tugagan, lekin davlat yoki o'quvchi puli hali tushmagan qismdan kutilayotgan ulush (pul tushgach beriladi).
   */
  async teacherEarnings(scope: FilialScope, month: string, teacherUserId?: number) {
    const all = await this.ledgers(await this.scopedStudents(scope));
    type Entry = { teacherUserId: number; teacherName: string; earned: number; later: number; items: Array<Record<string, unknown>>; laterItems: Array<Record<string, unknown>> };
    const map = new Map<number, Entry>();
    const entryOf = (id: number, name: string | null) => {
      const found = map.get(id) ?? { teacherUserId: id, teacherName: name ?? '', earned: 0, later: 0, items: [], laterItems: [] };
      map.set(id, found);
      return found;
    };
    const monthEnd = `${month}-31`;
    for (const { student, project, rows } of all.values()) {
      if (!student.teacherUserId || (teacherUserId && student.teacherUserId !== teacherUserId)) continue;
      for (const r of rows) {
        if (r.teacherMonth === month && r.teacher > 0) {
          const entry = entryOf(student.teacherUserId, student.teacherName);
          entry.earned += r.teacher;
          entry.items.push({ studentId: student.id, fullName: student.fullName, projectName: project.name, no: r.no, kind: r.kind, net: r.net, attendancePct: r.attendancePct, teacherPct: project.teacherPct, amount: r.teacher });
        }
        // Tugagan (tanlangan oy oxirigacha), hali to'liq tushmagan davr: tushsa o'qituvchiga shuncha yoziladi.
        const missing = Math.max(0, r.due - r.received);
        if (!r.settled && r.to <= monthEnd && missing > 0) {
          // Davomat hali belgilanmagan bo'lsa to'liq olinadi (davomat yozilgach shu bo'yicha kesiladi).
          const estimated = r.kind === 'self' && r.attendancePct === null;
          const amount = teacherEarning({ kind: r.kind, net: missing, teacherPct: project.teacherPct, attendancePct: estimated ? 100 : r.attendancePct });
          if (amount <= 0) continue;
          const entry = entryOf(student.teacherUserId, student.teacherName);
          entry.later += amount;
          entry.laterItems.push({ studentId: student.id, fullName: student.fullName, projectName: project.name, no: r.no, kind: r.kind, missing, amount, estimated,
            attendancePct: r.attendancePct, waitingFor: r.kind === 'state' ? 'davlat puli' : 'öquvçi tölovi' });
        }
      }
    }
    const paid: Array<{ teacherUserId: number; paid: number }> = await this.db.query(
      `SELECT teacher_user_id AS "teacherUserId", SUM(amount)::float8 AS paid FROM project_teacher_payouts WHERE period = $1 GROUP BY 1`, [month]);
    const paidBy = new Map(paid.map((p) => [p.teacherUserId, p.paid]));
    return [...map.values()]
      .map((t) => ({ ...t, paid: paidBy.get(t.teacherUserId) ?? 0, left: t.earned - (paidBy.get(t.teacherUserId) ?? 0) }))
      .sort((a, b) => a.teacherName.localeCompare(b.teacherName));
  }

  async payout(dto: PayoutDto, userId: number, scope: FilialScope) {
    if (dto.period > todayIso().slice(0, 7)) throw new BadRequestException('Kelajak oy uçun tölab bölmaydi.');
    const [row] = await this.teacherEarnings(scope, dto.period, dto.teacherUserId);
    if (!row || row.earned <= 0) throw new BadRequestException('Bu oyda o‘qituvçiga loyihadan hisoblangan pul yöq.');
    if (dto.amount > row.left + 0.5) throw new BadRequestException(`Ko‘pi bilan ${Math.max(0, Math.round(row.left))} söm tölaş mumkin.`);
    await this.db.query(`INSERT INTO project_teacher_payouts (teacher_user_id, period, amount, paid_by) VALUES ($1, $2, $3, $4)`, [dto.teacherUserId, dto.period, dto.amount, userId]);
    return { ok: true };
  }

  /** O'qituvchining o'z loyiha ulushi (filial cheklovisiz, faqat o'zi). */
  async myEarnings(userId: number, month: string) {
    const students: StudentRow[] = await this.db.query(`${STUDENT_SELECT} WHERE s.teacher_user_id = $1`, [userId]);
    const all = await this.ledgers(students);
    const items: Array<Record<string, unknown>> = [];
    let earned = 0;
    for (const { student, project, rows } of all.values()) {
      for (const r of rows) {
        if (r.teacherMonth !== month || r.teacher <= 0) continue;
        earned += r.teacher;
        items.push({ fullName: student.fullName, projectName: project.name, no: r.no, kind: r.kind, attendancePct: r.attendancePct, amount: r.teacher });
      }
    }
    const [paid] = await this.db.query(`SELECT COALESCE(SUM(amount), 0)::float8 AS paid FROM project_teacher_payouts WHERE teacher_user_id = $1 AND period = $2`, [userId, month]);
    return { month, earned, paid: paid.paid, students: students.filter((s) => s.status !== 'left').length, items };
  }

  assertMonth(month: string | undefined): string {
    const value = month ?? todayIso().slice(0, 7);
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(value)) throw new BadRequestException('Oy YYYY-MM körinişida bölsin.');
    return value;
  }

  assertDay(day: string | undefined): string {
    const value = day ?? todayIso();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new BadRequestException('Kun YYYY-MM-DD körinişida bölsin.');
    return value;
  }
}
