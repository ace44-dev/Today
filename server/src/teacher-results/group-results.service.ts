import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import type { FilialScope } from '../filials/filial-scope.js';
import { daysLeft, meetsMinimum } from './group-results-logic.js';

type Actor = { sub: number; role: string };
type Rule = { subject: string; deadlineDays: number; minType: string | null; minLevel: string | null; finePerStudent: number };

const DEFAULT_DEADLINE_DAYS = 30;
const MANAGER_ROLES = ['superadmin', 'manager', 'head_manager'];

const RULE_SELECT = `SELECT subject, deadline_days AS "deadlineDays", min_type AS "minType", min_level AS "minLevel",
                            fine_per_student AS "finePerStudent", updated_at AS "updatedAt" FROM result_rules`;

/**
 * Tugatilgan guruh natijalari va natija qilmagan o'quvchilar uchun o'qituvchi jarimasi.
 * Jarima o'qituvchining KPI daftariga manfiy yozuv bo'lib tushadi (oylik varaqasida KPI dan ayriladi).
 */
@Injectable()
export class GroupResultsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(GroupResultsService.name);
  private timer?: NodeJS.Timeout;

  constructor(private readonly dataSource: DataSource) {}

  onModuleInit() {
    if (process.env.VITEST) return;
    this.timer = setInterval(() => void this.settle().catch((error) => this.logger.warn(`Natija jarimasi: ${error instanceof Error ? error.message : error}`)), 60 * 60_000);
    this.timer.unref();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  private async today(): Promise<string> {
    const [{ today }] = await this.dataSource.query(`SELECT (now() AT TIME ZONE 'Asia/Tashkent')::date::text AS today`);
    return today;
  }

  // ---------- Qoidalar (superadmin) ----------

  async rules() {
    const rules = await this.dataSource.query(`${RULE_SELECT} ORDER BY subject`);
    const subjects: { subject: string }[] = await this.dataSource.query(
      `SELECT DISTINCT subject FROM groups WHERE subject IS NOT NULL AND btrim(subject) <> '' ORDER BY subject`,
    );
    const known = new Set(rules.map((rule: Rule) => rule.subject));
    const missing = subjects.filter((item) => !known.has(item.subject)).map((item) => ({
      subject: item.subject, deadlineDays: DEFAULT_DEADLINE_DAYS, minType: null, minLevel: null, finePerStudent: 0, updatedAt: null,
    }));
    return [...rules, ...missing].sort((a, b) => a.subject.localeCompare(b.subject));
  }

  async saveRule(subject: string, dto: { deadlineDays: number; minType?: string | null; minLevel?: string | null; finePerStudent: number }, actor: Actor) {
    const name = subject.trim();
    if (!name) throw new BadRequestException('Fan nomi bo‘sh.');
    const minType = dto.minType?.trim() || null;
    const minLevel = minType ? dto.minLevel?.trim() || null : null;
    await this.dataSource.query(
      `INSERT INTO result_rules (subject, deadline_days, min_type, min_level, fine_per_student, updated_by, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, now())
       ON CONFLICT (subject) DO UPDATE SET deadline_days = EXCLUDED.deadline_days, min_type = EXCLUDED.min_type,
         min_level = EXCLUDED.min_level, fine_per_student = EXCLUDED.fine_per_student, updated_by = EXCLUDED.updated_by, updated_at = now()`,
      [name, dto.deadlineDays, minType, minLevel, dto.finePerStudent, actor.sub],
    );
    const [row] = await this.dataSource.query(`${RULE_SELECT} WHERE subject = $1`, [name]);
    return row;
  }

  private async ruleOf(db: DataSource | EntityManager, subject: string): Promise<Rule> {
    const [rule] = await db.query(`${RULE_SELECT} WHERE subject = $1`, [subject]);
    return rule ?? { subject, deadlineDays: DEFAULT_DEADLINE_DAYS, minType: null, minLevel: null, finePerStudent: 0 };
  }

  private async levelOrder(db: DataSource | EntityManager, typeId: string): Promise<string[]> {
    const [row] = await db.query(`SELECT levels FROM kpi_rules WHERE key = $1`, [`result_${typeId}`]);
    return ((row?.levels ?? []) as { label: string }[]).map((level) => level.label);
  }

  // ---------- Guruhni tugatish (menejer) ----------

  async endGroup(groupId: number, actor: Actor, scope: FilialScope) {
    const today = await this.today();
    return this.dataSource.transaction(async (db) => {
      const [group] = await db.query(
        `SELECT id, name, subject, filial_id AS "filialId", teacher_user_id AS "teacherId", manager_user_id AS "managerId", ended_at AS "endedAt"
         FROM groups WHERE id = $1 FOR UPDATE`, [groupId]);
      if (!group) throw new NotFoundException('Guruh topilmadi.');
      if (!scope.ids.includes(group.filialId)) throw new ForbiddenException('Bu guruh sizning filialingizda emas.');
      if (actor.role === 'manager' && group.managerId && group.managerId !== actor.sub) {
        throw new ForbiddenException('Bu guruh boshqa menejerga biriktirilgan.');
      }
      if (group.endedAt) throw new ConflictException('Guruh allaqachon tugatilgan.');
      const rule = await this.ruleOf(db, group.subject);
      const [{ deadline }] = await db.query(`SELECT ($1::date + $2::int)::text AS deadline`, [today, rule.deadlineDays]);
      const members: { id: string; fullName: string }[] = await db.query(
        `SELECT s.id, s.full_name AS "fullName" FROM group_members m JOIN student_intakes s ON s.id = m.student_id WHERE m.group_id = $1`, [groupId]);
      if (members.length === 0) throw new BadRequestException('Guruhda o‘quvchi yo‘q: tugatish uchun kamida bitta o‘quvchi kerak.');
      await db.query(
        `UPDATE groups SET is_active = false, ended_at = now(), ended_by = $2, result_deadline = $3::date WHERE id = $1`,
        [groupId, actor.sub, deadline]);
      for (const member of members) {
        await db.query(
          `INSERT INTO group_results (group_id, student_id, student_name, teacher_id) VALUES ($1, $2, $3, $4)
           ON CONFLICT (group_id, student_id) DO NOTHING`,
          [groupId, member.id, member.fullName, group.teacherId]);
      }
      if (group.teacherId) {
        await db.query(
          `INSERT INTO user_notifications (user_id, kind, title, body) VALUES ($1, 'group_results', $2, $3)`,
          [group.teacherId, `Guruh tugatildi: ${group.name}`,
            `${members.length} ta o‘quvchining sertifikat natijasini ${deadline} gacha kiriting. Natija kiritilmagan yoki minimal darajadan past o‘quvchi uchun jarima yoziladi. «Tugatilgan guruhlar» bo‘limiga kiring.`]);
      }
      return { ok: true, deadline, students: members.length };
    });
  }

  // ---------- Ro'yxat ----------

  async list(actor: Actor, scope: FilialScope) {
    await this.settle();
    const today = await this.today();
    const teacherOnly = actor.role === 'teacher' || actor.role === 'support_teacher';
    const groups = await this.dataSource.query(
      `SELECT g.id, g.name, g.subject, g.ended_at AS "endedAt", g.result_deadline::text AS deadline,
              g.teacher_user_id AS "teacherId", t.full_name AS "teacherName", f.name AS "filialName", eb.full_name AS "endedByName",
              r.min_type AS "minType", r.min_level AS "minLevel", COALESCE(r.fine_per_student, 0) AS "finePerStudent"
       FROM groups g
       LEFT JOIN users t ON t.id = g.teacher_user_id
       LEFT JOIN users eb ON eb.id = g.ended_by
       LEFT JOIN filials f ON f.id = g.filial_id
       LEFT JOIN result_rules r ON r.subject = g.subject
       WHERE g.ended_at IS NOT NULL
         AND ${teacherOnly ? 'g.teacher_user_id = $1' : 'g.filial_id = ANY($1::int[])'}
       ORDER BY g.result_deadline DESC, g.id DESC
       LIMIT 200`,
      [teacherOnly ? actor.sub : scope.ids]);
    if (groups.length === 0) return { today, groups: [] };
    const students = await this.dataSource.query(
      `SELECT gr.id, gr.group_id AS "groupId", gr.student_id AS "studentId", gr.student_name AS "studentName", gr.status, gr.passed,
              gr.absent_reason AS "absentReason", gr.reject_note AS "rejectNote", gr.fine_amount AS "fineAmount", gr.fined_at AS "finedAt",
              cb.full_name AS "confirmedByName",
              CASE WHEN tr.id IS NULL THEN NULL ELSE json_build_object(
                'id', tr.id::text, 'typeId', tr.type_id, 'score', tr.score, 'certificateNo', tr.certificate_no,
                'examDate', tr.exam_date::text, 'file', json_build_object('name', tr.file_name, 'url', tr.file_url)) END AS result
       FROM group_results gr
       LEFT JOIN teacher_results tr ON tr.id = gr.result_id
       LEFT JOIN users cb ON cb.id = gr.confirmed_by
       WHERE gr.group_id = ANY($1::int[])
       ORDER BY gr.student_name`,
      [groups.map((group: { id: number }) => group.id)]);
    return {
      today,
      groups: groups.map((group: { id: number; deadline: string }) => {
        const items = students.filter((student: { groupId: number }) => student.groupId === group.id);
        const count = (status: string) => items.filter((item: { status: string }) => item.status === status).length;
        return {
          ...group,
          daysLeft: daysLeft(group.deadline, today),
          students: items,
          summary: {
            total: items.length,
            passed: items.filter((item: { status: string; passed: boolean }) => item.status === 'result' && item.passed).length,
            below: items.filter((item: { status: string; passed: boolean }) => item.status === 'result' && !item.passed).length,
            pending: count('pending'),
            absentPending: count('absent_pending'),
            absent: count('absent'),
            fined: count('fined'),
          },
        };
      }),
    };
  }

  // ---------- O'qituvchi amallari ----------

  private async loadForTeacher(db: DataSource | EntityManager, id: number, actor: Actor) {
    const [row] = await db.query(
      `SELECT gr.id, gr.status, gr.teacher_id AS "teacherId", gr.student_name AS "studentName", gr.group_id AS "groupId",
              g.name AS "groupName", g.subject, g.filial_id AS "filialId", g.manager_user_id AS "managerId",
              g.result_deadline::text AS deadline
       FROM group_results gr JOIN groups g ON g.id = gr.group_id WHERE gr.id = $1 FOR UPDATE OF gr`, [id]);
    if (!row) throw new NotFoundException('O‘quvchi yozuvi topilmadi.');
    if (row.teacherId !== actor.sub) throw new ForbiddenException('Bu guruh sizniki emas.');
    const today = await this.today();
    if (daysLeft(row.deadline, today) < 0) throw new ConflictException('Natija kiritish muddati tugagan.');
    return row;
  }

  /** Yangi kiritilgan sertifikat natijasini o'quvchiga bog'laydi (teacher-results.create ichida, tranzaksiyada). */
  async attachResult(db: EntityManager, groupResultId: number, resultId: number, result: { typeId: string; score: string }, actor: Actor) {
    const row = await this.loadForTeacher(db, groupResultId, actor);
    const [current] = await db.query(`SELECT passed FROM group_results WHERE id = $1`, [groupResultId]);
    const retake = row.status === 'result' && current?.passed === false;
    if (!['pending', 'absent_pending'].includes(row.status) && !retake) throw new ConflictException('Bu o‘quvchining natijasi allaqachon belgilangan.');
    const rule = await this.ruleOf(db, row.subject);
    const passed = meetsMinimum(rule, result, rule.minType ? await this.levelOrder(db, rule.minType) : []);
    await db.query(
      `UPDATE group_results SET status = 'result', result_id = $2, passed = $3, absent_reason = NULL, absent_at = NULL, reject_note = NULL WHERE id = $1`,
      [groupResultId, resultId, passed]);
    return { passed, studentName: row.studentName as string, groupName: row.groupName as string };
  }

  /** Sertifikat yo'q: "topshirmadi" — menejer tasdiqlaguncha kutadi. */
  async markAbsent(id: number, reason: string, actor: Actor) {
    const text = reason.trim();
    if (text.length < 5) throw new BadRequestException('Sababni yozing (kamida bir necha so‘z).');
    return this.dataSource.transaction(async (db) => {
      const row = await this.loadForTeacher(db, id, actor);
      if (row.status !== 'pending') throw new ConflictException('Faqat natijasi kiritilmagan o‘quvchini belgilash mumkin.');
      await db.query(
        `UPDATE group_results SET status = 'absent_pending', absent_reason = $2, absent_at = now(), reject_note = NULL WHERE id = $1`, [id, text]);
      await db.query(
        `INSERT INTO user_notifications (user_id, kind, title, body)
         SELECT u.id, 'group_results', $1, $2 FROM users u
         WHERE u.is_active AND ((u.role = 'manager' AND u.filial_id = $3 AND ($4::int IS NULL OR u.id = $4::int)) OR u.role = 'head_manager')`,
        [`Tasdiqlang: ${row.studentName} imtihon topshirmagan`,
          `${row.groupName}: o‘qituvchi «topshirmadi» deb belgiladi. Sabab: ${text}. «Tugatilgan guruhlar» bo‘limida tasdiqlang yoki rad eting.`,
          row.filialId, row.managerId]);
      return { ok: true };
    });
  }

  // ---------- Menejer tasdig'i ----------

  async confirmAbsent(id: number, approve: boolean, note: string | undefined, actor: Actor, scope: FilialScope) {
    if (!MANAGER_ROLES.includes(actor.role)) throw new ForbiddenException();
    return this.dataSource.transaction(async (db) => {
      const [row] = await db.query(
        `SELECT gr.status, gr.teacher_id AS "teacherId", gr.student_name AS "studentName", g.name AS "groupName",
                g.filial_id AS "filialId", g.manager_user_id AS "managerId"
         FROM group_results gr JOIN groups g ON g.id = gr.group_id WHERE gr.id = $1 FOR UPDATE OF gr`, [id]);
      if (!row) throw new NotFoundException('Yozuv topilmadi.');
      if (!scope.ids.includes(row.filialId)) throw new ForbiddenException('Bu guruh sizning filialingizda emas.');
      if (actor.role === 'manager' && row.managerId && row.managerId !== actor.sub) throw new ForbiddenException('Bu guruh boshqa menejerga biriktirilgan.');
      if (row.status !== 'absent_pending') throw new ConflictException('Tasdiqlanadigan so‘rov yo‘q.');
      const reject = (note ?? '').trim();
      if (!approve && reject.length < 3) throw new BadRequestException('Rad etish sababini yozing.');
      await db.query(
        approve
          ? `UPDATE group_results SET status = 'absent', confirmed_by = $2, confirmed_at = now(), reject_note = NULL WHERE id = $1`
          : `UPDATE group_results SET status = 'pending', confirmed_by = $2, confirmed_at = now(), reject_note = $3 WHERE id = $1`,
        approve ? [id, actor.sub] : [id, actor.sub, reject]);
      if (row.teacherId) {
        await db.query(`INSERT INTO user_notifications (user_id, kind, title, body) VALUES ($1, 'group_results', $2, $3)`,
          [row.teacherId,
            approve ? `Tasdiqlandi: ${row.studentName} topshirmagan` : `Rad etildi: ${row.studentName}`,
            approve
              ? `${row.groupName}: «topshirmadi» tasdiqlandi, bu o‘quvchi uchun jarima yozilmaydi.`
              : `${row.groupName}: «topshirmadi» rad etildi. Sabab: ${reject}. Muddat ichida natijani kiriting.`]);
      }
      return { ok: true };
    });
  }

  /** Natija noto'g'ri deb topilsa: o'quvchi yana "natija kutilmoqda" holatiga qaytadi (muddat o'tgan bo'lsa jarima). */
  async onResultFlagged(db: EntityManager, resultId: number) {
    await db.query(`UPDATE group_results SET status = 'pending', result_id = NULL, passed = NULL WHERE result_id = $1 AND status = 'result'`, [resultId]);
  }

  // ---------- Muddat o'tgach jarima ----------

  async settle(): Promise<number> {
    const today = await this.today();
    const due: { id: number; teacherId: number | null; studentName: string; groupName: string; filialId: number; fine: number; status: string; passed: boolean | null }[] =
      await this.dataSource.query(
        `SELECT gr.id, gr.teacher_id AS "teacherId", gr.student_name AS "studentName", g.name AS "groupName", g.filial_id AS "filialId",
                COALESCE(r.fine_per_student, 0) AS fine, gr.status, gr.passed
         FROM group_results gr
         JOIN groups g ON g.id = gr.group_id
         LEFT JOIN result_rules r ON r.subject = g.subject
         WHERE g.result_deadline < $1::date
           AND (gr.status IN ('pending', 'absent_pending') OR (gr.status = 'result' AND gr.passed = false))`,
        [today]);
    for (const row of due) {
      await this.dataSource.transaction(async (db) => {
        const updated = await db.query(
          `UPDATE group_results SET status = 'fined', fine_amount = $2, fined_at = now()
           WHERE id = $1 AND status <> 'fined' RETURNING id`, [row.id, row.fine]);
        if (!updated.length || !row.teacherId || row.fine <= 0) return;
        const why = row.status === 'result' ? 'natija minimal darajadan past' : 'natija kiritilmagan';
        await db.query(
          `INSERT INTO kpi_entries (user_id, rule_key, amount, period, ref_type, ref_id, label, filial_id)
           VALUES ($1, 'result_missing', $2, to_char((now() AT TIME ZONE 'Asia/Tashkent'), 'YYYY-MM'), 'group_result', $3, $4, $5)`,
          [row.teacherId, -row.fine, String(row.id), `Jarima: ${row.studentName} (${row.groupName}) — ${why}`, row.filialId]);
        await db.query(`INSERT INTO user_notifications (user_id, kind, title, body) VALUES ($1, 'group_results', $2, $3)`,
          [row.teacherId, `Jarima: ${row.studentName}`,
            `${row.groupName}: muddat tugadi, ${why}. ${row.fine.toLocaleString('ru-RU')} so‘m jarima yozildi.`]);
      });
    }
    return due.length;
  }
}
