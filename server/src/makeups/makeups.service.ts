import type { FilialScope } from '../filials/filial-scope.js';
import { userInScope } from '../filials/user-scope.js';
import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import { syncMakeups } from './makeups-sync.js';
import { PERIOD, type AssignMakeupDto, type CompleteMakeupDto, type UpdateMakeupSettingsDto } from './makeups.dto.js';

type Actor = { sub: number; role: string };
const MANAGE_ROLES = ['superadmin', 'manager', 'head_manager', 'head_teacher'];

const MAKEUP_SELECT = `
  SELECT m.id, m.status, m.kind, m.assignee, m.scheduled_date::text AS "scheduledDate", m.topic, m.note, m.completed_at AS "completedAt",
         m.support_teacher_id AS "supportTeacherId", st.full_name AS "supportTeacherName",
         l.id AS "lessonId", l.lesson_date::text AS "lessonDate", l.topic AS "lessonTopic",
         s.id AS "studentId", s.full_name AS "studentName", g.id AS "groupId", g.name AS "groupName",
         tc.user_id AS "teacherId", t.full_name AS "teacherName",
         e.note AS "absenceNote"
  FROM makeup_lessons m
  JOIN lesson_plans l ON l.id = m.lesson_id
  JOIN school_students s ON s.id = m.student_id
  JOIN school_groups g ON g.id = l.group_id
  JOIN teachers tc ON tc.id = g.teacher_id
  JOIN users t ON t.id = tc.user_id
  LEFT JOIN users st ON st.id = m.support_teacher_id
  LEFT JOIN lesson_journal_entries e ON e.lesson_id = m.lesson_id AND e.student_id = m.student_id`;

@Injectable()
export class MakeupsService {
  constructor(private readonly dataSource: DataSource) {}

  /** Ro'yxat ochilganda ehtiyot chorasi: davomat saqlanganda sinxronlanmagan bo'lsa ham hammasi moslanadi. */
  private sync() {
    return syncMakeups(this.dataSource);
  }

  /** Superadmin/menejer — hammasi; support teacher — ochiq (olish mumkin) va o'ziga tegishlilar. */
  async list(actor: Actor, status: string | undefined, scope: FilialScope) {
    await this.sync();
    const params: unknown[] = [scope.ids];
    const where: string[] = ['g.filial_id = ANY($1::int[])'];
    if (status) {
      if (!['open', 'assigned', 'done', 'cancelled'].includes(status)) throw new BadRequestException('Notöğri holat.');
      params.push(status);
      where.push(`m.status = $${params.length}`);
    }
    if (!MANAGE_ROLES.includes(actor.role)) {
      params.push(actor.sub);
      where.push(`m.assignee = 'support' AND (m.status = 'open' OR m.support_teacher_id = $${params.length})`);
    }
    return this.dataSource.query(
      `${MAKEUP_SELECT} ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY (m.status = 'open') DESC, l.lesson_date DESC, m.id DESC LIMIT 500`,
      params,
    );
  }

  supportTeachers(scope: FilialScope) {
    return this.dataSource.query(`SELECT id, full_name AS "fullName" FROM users u WHERE role = 'support_teacher' AND is_active = true AND ${userInScope('u', '$1', scope)} ORDER BY full_name`, [scope.ids]);
  }

  private async lockMakeup(manager: EntityManager, id: number) {
    const [row] = await manager.query(`SELECT id, status, support_teacher_id AS "supportTeacherId" FROM makeup_lessons WHERE id = $1 FOR UPDATE`, [id]);
    if (!row) throw new NotFoundException('Qoldirilgan dars topilmadi.');
    return row as { id: number; status: string; supportTeacherId: number | null };
  }

  private async one(id: number) {
    const [row] = await this.dataSource.query(`${MAKEUP_SELECT} WHERE m.id = $1`, [id]);
    return row;
  }

  /** Support teacher ochiq darsni o'ziga oladi. */
  async take(id: number, actor: Actor, scheduledDate?: string) {
    await this.dataSource.transaction(async (manager) => {
      const row = await this.lockMakeup(manager, id);
      if (row.status !== 'open') throw new ConflictException('Bu dars allaqaçon olingan yoki bekor qilingan.');
      await manager.query(
        `UPDATE makeup_lessons SET status = 'assigned', assignee = 'support', support_teacher_id = $2, scheduled_date = $3, updated_at = now() WHERE id = $1`,
        [id, actor.sub, scheduledDate ?? null],
      );
    });
    return this.one(id);
  }

  /** Superadmin/menejer darsni support teacherga biriktiradi (yoki boshqasiga o'tkazadi). */
  async assign(id: number, dto: AssignMakeupDto, scope: FilialScope) {
    const [support] = await this.dataSource.query(`SELECT id FROM users u WHERE id = $1 AND role = 'support_teacher' AND is_active = true AND ${userInScope('u', '$2', scope)}`, [dto.supportTeacherId, scope.ids]);
    if (!support) throw new NotFoundException('Support teacher topilmadi.');
    await this.dataSource.transaction(async (manager) => {
      const row = await this.lockMakeup(manager, id);
      if (row.status === 'done' || row.status === 'cancelled') throw new ConflictException('Bu dars yakunlangan yoki bekor qilingan.');
      await manager.query(
        `UPDATE makeup_lessons SET status = 'assigned', assignee = 'support', support_teacher_id = $2, scheduled_date = $3, updated_at = now() WHERE id = $1`,
        [id, dto.supportTeacherId, dto.scheduledDate ?? null],
      );
    });
    return this.one(id);
  }

  /** O'ziga olingan, hali o'tilmagan darsni qaytarish (support teacher) yoki bo'shatish (admin). */
  async release(id: number, actor: Actor) {
    await this.dataSource.transaction(async (manager) => {
      const row = await this.lockMakeup(manager, id);
      if (row.status !== 'assigned') throw new ConflictException('Faqat biriktirilgan, hali ötilmagan darsni qaytariş mumkin.');
      if (!MANAGE_ROLES.includes(actor.role) && row.supportTeacherId !== actor.sub) throw new ForbiddenException('Bu dars sizga biriktirilmagan.');
      await manager.query(`UPDATE makeup_lessons SET status = 'open', support_teacher_id = NULL, scheduled_date = NULL, updated_at = now() WHERE id = $1`, [id]);
    });
    return this.one(id);
  }

  /** Dars o'tildi: pul shu support teacherga hisoblanadi. */
  async complete(id: number, dto: CompleteMakeupDto, actor: Actor) {
    const topic = dto.topic.trim();
    if (!topic) throw new BadRequestException('Dars mavzusini yozing.');
    await this.dataSource.transaction(async (manager) => {
      const row = await this.lockMakeup(manager, id);
      if (row.status !== 'assigned') throw new ConflictException('Faqat öziga biriktirilgan dars yakunlanadi.');
      if (actor.role !== 'superadmin' && row.supportTeacherId !== actor.sub) throw new ForbiddenException('Bu dars sizga biriktirilmagan.');
      await manager.query(
        `UPDATE makeup_lessons SET status = 'done', topic = $2, note = $3, completed_at = now(), completed_by = $4, updated_at = now() WHERE id = $1`,
        [id, topic, dto.note.trim(), actor.sub],
      );
    });
    return this.one(id);
  }

  /** O'qituvchi: o'z guruhlarida mavzuni qayta o'tishi kerak bo'lgan o'quvchilar (mavzu testida 1–2-darajada past natija). */
  async teacherRetakes(actor: Actor) {
    return this.dataSource.query(
      `${MAKEUP_SELECT} WHERE m.kind = 'retake' AND m.assignee = 'teacher' AND tc.user_id = $1
         ORDER BY (m.status = 'open') DESC, m.created_at DESC LIMIT 300`, [actor.sub]);
  }

  private async lockTeacherRetake(manager: EntityManager, id: number, actor: Actor) {
    const [row] = await manager.query(
      `SELECT m.id, m.status, m.kind, m.assignee, tc.user_id AS "teacherId", g.filial_id AS "filialId",
              s.full_name AS "studentName", g.name AS "groupName", m.topic
         FROM makeup_lessons m JOIN lesson_plans l ON l.id = m.lesson_id JOIN school_groups g ON g.id = l.group_id
         JOIN teachers tc ON tc.id = g.teacher_id JOIN school_students s ON s.id = m.student_id
        WHERE m.id = $1 FOR UPDATE OF m`, [id]);
    if (!row) throw new NotFoundException('Dars topilmadi.');
    if (row.kind !== 'retake' || row.assignee !== 'teacher') throw new ConflictException('Bu qayta ötiş sizda emas.');
    if (actor.role !== 'superadmin' && row.teacherId !== actor.sub) throw new ForbiddenException('Bu öquvçi sizning guruhingizda emas.');
    if (row.status !== 'open') throw new ConflictException('Bu qayta ötiş allaqaçon yopilgan.');
    return row as { id: number; filialId: number | null; studentName: string; groupName: string; topic: string | null };
  }

  /** O'qituvchi mavzuni o'zi qayta o'tdi (alohida pul yozilmaydi: mavzu yaxshi o'zlashtirilmagani uchun). */
  async teacherRetakeDone(id: number, note: string, actor: Actor) {
    await this.dataSource.transaction(async (manager) => {
      await this.lockTeacherRetake(manager, id, actor);
      await manager.query(
        `UPDATE makeup_lessons SET status = 'done', note = CASE WHEN $2 = '' THEN note ELSE $2 END,
                completed_at = now(), completed_by = $3, updated_at = now() WHERE id = $1`,
        [id, note.trim(), actor.sub]);
    });
    return this.one(id);
  }

  /** O'qituvchi o'tolmaydi: qayta o'tish support navbatiga o'tadi, filial supportlariga xabar boradi. */
  async teacherRetakeToSupport(id: number, actor: Actor) {
    await this.dataSource.transaction(async (manager) => {
      const row = await this.lockTeacherRetake(manager, id, actor);
      await manager.query(`UPDATE makeup_lessons SET assignee = 'support', updated_at = now() WHERE id = $1`, [id]);
      const supports: { id: number }[] = await manager.query(
        `SELECT id FROM users WHERE role = 'support_teacher' AND is_active AND (filial_id IS NULL OR filial_id = $1)`, [row.filialId]);
      for (const support of supports) {
        await manager.query(`INSERT INTO user_notifications (user_id, kind, title, body) VALUES ($1, 'makeup_open', $2, $3)`,
          [support.id, `Mavzu qayta ötiladi: ${row.studentName}`,
            `${row.groupName}: «${row.topic ?? 'mavzu'}» mavzusini qayta ötib bering (öqituvçi supportga yubordi).`]);
      }
    });
    return this.one(id);
  }

  async cancel(id: number) {
    await this.dataSource.transaction(async (manager) => {
      const row = await this.lockMakeup(manager, id);
      if (row.status === 'done') throw new ConflictException('Ötilgan darsni bekor qilib bölmaydi.');
      await manager.query(
        `UPDATE makeup_lessons SET status = 'cancelled', support_teacher_id = NULL, note = 'Administrator tomonidan bekor qilindi', updated_at = now() WHERE id = $1`,
        [id],
      );
    });
    return this.one(id);
  }

  async getSettings() {
    const [row] = await this.dataSource.query(
      `SELECT teacher_rate AS "teacherRate", makeup_from::text AS "makeupFrom" FROM makeup_settings WHERE id = 1`,
    );
    return row;
  }

  async updateSettings(dto: UpdateMakeupSettingsDto) {
    await this.dataSource.query(
      `UPDATE makeup_settings SET teacher_rate = $1, makeup_from = $2, updated_at = now() WHERE id = 1`,
      [dto.teacherRate, dto.makeupFrom],
    );
    return this.getSettings();
  }

  private async currentPeriod(): Promise<string> {
    const [{ period }] = await this.dataSource.query(`SELECT to_char(now() AT TIME ZONE 'Asia/Tashkent', 'YYYY-MM') AS period`);
    return period;
  }

  /**
   * Oylik dars to'lovi (dars birligi = bitta o'quvchining bitta darsi):
   * - o'qituvchi: o'z guruhlarida o'quvchi QATNASHGAN (keldi/kechikdi) darslar × stavka — kelmagan o'quvchi darsi hisoblanmaydi.
   * Support teacher qoldirilgan darsni o'tgani uchun qo'shimcha pul olmaydi (u o'z ishini qiladi, oyligi alohida).
   */
  async pay(actor: Actor, scope: FilialScope, periodParam?: string) {
    const period = periodParam || (await this.currentPeriod());
    if (!PERIOD.test(period)) throw new BadRequestException('Davr YYYY-OO körinişida bölsin.');
    const settings = await this.getSettings();
    const own = actor.role === 'teacher' || actor.role === 'support_teacher';
    const userFilter = own ? actor.sub : null;

    const taught = await this.dataSource.query(
      `SELECT tc.user_id AS "userId", u.full_name AS "fullName",
              count(*) FILTER (WHERE e.attendance IN ('present', 'late'))::int AS paid,
              count(*) FILTER (WHERE e.attendance = 'absent')::int AS unpaid
       FROM lesson_journal_entries e
       JOIN lesson_plans l ON l.id = e.lesson_id
       JOIN school_groups g ON g.id = l.group_id
       JOIN teachers tc ON tc.id = g.teacher_id
       JOIN users u ON u.id = tc.user_id
       WHERE to_char(l.lesson_date, 'YYYY-MM') = $1 AND ($2::int IS NULL OR tc.user_id = $2) AND g.filial_id = ANY($3::int[])
       GROUP BY tc.user_id, u.full_name ORDER BY u.full_name`,
      [period, userFilter, scope.ids],
    );
    const teachers = (actor.role === 'support_teacher' ? [] : taught).map((row: { userId: number; fullName: string; paid: number; unpaid: number }) => ({
      ...row, amount: row.paid * settings.teacherRate,
    }));
    return { period, settings, teachers };
  }
}
