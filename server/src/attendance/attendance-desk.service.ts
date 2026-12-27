import type { FilialScope } from '../filials/filial-scope.js';
import { groupOwnerSql, type GroupOwner } from '../groups/group-owner.js';
import { BadRequestException, Injectable, Logger, NotFoundException, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { generateLessonPlans } from '../school/lesson-plan-generator.js';
import { syncMakeups } from '../makeups/makeups-sync.js';
import { markAttendanceTaken } from './attendance-mark.js';
import { applyLateRule, lateMarkedAtSql } from './late-rule.js';
import type { SaveSheetDto, UpdateAttendanceSettingsDto } from './attendance-desk.dto.js';

const CHECK_EVERY_MS = 60_000;
/** Server qayta ishga tushganda juda eski darslar uchun ogohlantirish yog'ilib ketmasligi uchun: dars boshlanganidan keyin shu daqiqagacha. */
const ALERT_WINDOW_MIN = 90;
const MAX_BACK_DAYS = 7;

type Actor = { sub: number; role: string };

/**
 * Davomat stoli: menejer/superadmin kechikkan darslar davomatini oladi.
 * Dars boshlanib `grace_minutes` o'tsa va davomat olinmagan bo'lsa, menejerlarga bildirishnoma yuboriladi.
 * KPI: davomatni birinchi olgan odamga (o'qituvchi yoki menejer) yoziladi.
 */
@Injectable()
export class AttendanceDeskService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(AttendanceDeskService.name);
  private timer?: NodeJS.Timeout;

  constructor(private readonly dataSource: DataSource) {}

  onModuleInit() {
    this.timer = setInterval(() => void this.alertMissing().catch((error) => this.logger.warn(`Davomat nazorati: ${error instanceof Error ? error.message : error}`)), CHECK_EVERY_MS);
    this.timer.unref();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  async getSettings() {
    const [row] = await this.dataSource.query(
      `SELECT grace_minutes AS "graceMinutes", warn_minutes AS "warnMinutes", contact_minutes AS "contactMinutes" FROM attendance_settings WHERE id = 1`,
    );
    return row as { graceMinutes: number; warnMinutes: number; contactMinutes: number };
  }

  async updateSettings(dto: UpdateAttendanceSettingsDto) {
    const current = await this.getSettings();
    const next = { ...current, ...Object.fromEntries(Object.entries(dto).filter(([, v]) => v !== undefined)) };
    if (next.warnMinutes >= next.graceMinutes) throw new BadRequestException('Ogohlantiriş vaqti menejer davomat oladigan vaqtdan oldin bölsin.');
    await this.dataSource.query(
      `UPDATE attendance_settings SET grace_minutes = $1, warn_minutes = $2, contact_minutes = $3, updated_at = now() WHERE id = 1`,
      [next.graceMinutes, next.warnMinutes, next.contactMinutes],
    );
    return this.getSettings();
  }

  /**
   * Davomat olinmagan darslar: `warn_minutes` (7) da guruh menejeri va o'qituvchiga ogohlantirish,
   * `grace_minutes` (15) da filial menejerlariga "davomatni oling" xabari (har biri bir marta).
   */
  async alertMissing(): Promise<void> {
    const { graceMinutes, warnMinutes } = await this.getSettings();
    for (const row of await this.missingAfter(warnMinutes)) {
      if (!(await this.claim(`attn-warn:${row.groupId}:${row.date}:${row.start}`))) continue;
      const title = `Dars boşlanmadi: ${row.groupName}`;
      await this.notifyManagers(row, title,
        `${row.teacherName} ning soat ${row.start} dagi darsi boşlanganiga ${warnMinutes} daqiqa böldi, davomat olinmagan. O‘qituvçi bilan boğlanib aniqlang; ${graceMinutes} daqiqadan keyin davomatni siz olasiz.`);
      await this.dataSource.query(
        `INSERT INTO user_notifications (user_id, kind, title, body) VALUES ($1, 'attendance_missing', $2, $3)`,
        [row.teacherUserId, 'Davomatni oling', `Soat ${row.start} dagi «${row.groupName}» darsi boşlanganiga ${warnMinutes} daqiqa böldi. ${graceMinutes} daqiqagaça davomatni oling, keyin uni menejer oladi.`],
      );
    }
    for (const row of await this.missingAfter(graceMinutes)) {
      if (!(await this.claim(`attn-missing:${row.groupId}:${row.date}:${row.start}`))) continue;
      await this.notifyManagers(row, `Davomat olinmadi: ${row.groupName}`,
        `${row.teacherName} ning soat ${row.start} dagi darsi boşlanganiga ${graceMinutes} daqiqadan oşdi, davomat hali olinmagan. “Davomat” bölimidan davomatni oling.`);
    }
  }

  private async claim(key: string): Promise<boolean> {
    const claimed = await this.dataSource.query(`INSERT INTO push_log ("key") VALUES ($1) ON CONFLICT DO NOTHING RETURNING "key"`, [key]);
    return claimed.length > 0;
  }

  /** Guruh menejeriga; u biriktirilmagan yoki faol bo'lmasa — filialning hamma menejerlariga. */
  private async notifyManagers(row: { filialId: number; managerId: number | null }, title: string, body: string) {
    await this.dataSource.query(
      `INSERT INTO user_notifications (user_id, kind, title, body)
       SELECT u.id, 'attendance_missing', $1, $2 FROM users u WHERE u.role = 'manager' AND u.is_active = true AND u.filial_id = $3
          AND ($4::int IS NULL OR u.id = $4::int OR NOT EXISTS (SELECT 1 FROM users m WHERE m.id = $4::int AND m.is_active = true))`,
      [title, body, row.filialId, row.managerId],
    );
  }

  /** Bugun dars boshlanganiga `minutes` daqiqa (ALERT_WINDOW_MIN gacha) o'tgan va davomati olinmagan guruhlar. */
  private async missingAfter(minutes: number) {
    const rows: { groupId: number; groupName: string; teacherName: string; teacherUserId: number; start: string; date: string; filialId: number; managerId: number | null }[] = await this.dataSource.query(
      `WITH t AS (SELECT now() AT TIME ZONE 'Asia/Tashkent' AS ts)
       SELECT g.id AS "groupId", g.filial_id AS "filialId", g.name AS "groupName", u.full_name AS "teacherName", u.id AS "teacherUserId", t.ts::date::text AS date,
              to_char((slot->>'start_time')::time, 'HH24:MI') AS start, ag.manager_user_id AS "managerId"
       FROM school_groups g
       LEFT JOIN groups ag ON ag.id = g.admin_group_id
       CROSS JOIN t
       CROSS JOIN LATERAL jsonb_array_elements(g.schedule) AS slot
       JOIN teachers tc ON tc.id = g.teacher_id
       JOIN users u ON u.id = tc.user_id
       WHERE g.admin_group_id IS NOT NULL
         AND (slot->>'day_of_week')::int = extract(isodow FROM t.ts)::int
         AND t.ts::time >= (slot->>'start_time')::time + make_interval(mins => $1)
         AND t.ts::time <= (slot->>'start_time')::time + make_interval(mins => $1 + $2)
         AND EXISTS (SELECT 1 FROM school_students s WHERE s.group_id = g.id AND s.is_active = true)
         AND NOT EXISTS (SELECT 1 FROM lesson_plans l WHERE l.group_id = g.id AND l.lesson_date = t.ts::date AND l.attendance_at IS NOT NULL)`,
      [minutes, ALERT_WINDOW_MIN],
    );
    return rows;
  }

  /** Guruh foydalanuvchi ko'radigan filialda bo'lishi shart (aks holda 404). */
  private async assertGroup(groupId: number, scope: FilialScope) {
    const [row] = await this.dataSource.query(`SELECT 1 FROM school_groups WHERE id = $1 AND filial_id = ANY($2::int[])`, [groupId, scope.ids]);
    if (!row) throw new NotFoundException('Guruh topilmadi.');
  }

  private async today(): Promise<string> {
    const [{ today }] = await this.dataSource.query(`SELECT (now() AT TIME ZONE 'Asia/Tashkent')::date::text AS today`);
    return today;
  }

  private async checkDate(date: string) {
    const today = await this.today();
    const [{ ok }] = await this.dataSource.query(`SELECT ($1::date <= $2::date AND $1::date >= $2::date - $3::int) AS ok`, [date, today, MAX_BACK_DAYS]);
    if (!ok) throw new BadRequestException(`Davomat faqat bugun yoki oxirgi ${MAX_BACK_DAYS} kun uçun olinadi.`);
  }

  /** Berilgan kundagi jadvalli darslar: kim va qachon davomat olgani yoki kechikayotgani. */
  async pending(date: string | undefined, scope: FilialScope, owner?: GroupOwner) {
    const day = date ?? (await this.today());
    await this.checkDate(day);
    const { graceMinutes } = await this.getSettings();
    return this.dataSource.query(
      `WITH t AS (SELECT now() AT TIME ZONE 'Asia/Tashkent' AS ts)
       SELECT g.id AS "groupId", g.name AS "groupName", u.full_name AS "teacherName", rm.name AS "roomName",
              to_char((slot->>'start_time')::time, 'HH24:MI') AS start,
              to_char((slot->>'end_time')::time, 'HH24:MI') AS "end",
              l.attendance_at AS "takenAt", tb.full_name AS "takenByName", l.attendance_role AS "takenByRole",
              (SELECT count(*)::int FROM school_students s WHERE s.group_id = g.id AND s.is_active = true) AS "studentCount",
              CASE WHEN l.attendance_at IS NOT NULL THEN 'taken'
                   WHEN $1::date < t.ts::date THEN 'overdue'
                   WHEN t.ts::time >= (slot->>'start_time')::time + make_interval(mins => $2) THEN 'overdue'
                   WHEN t.ts::time >= (slot->>'start_time')::time THEN 'started'
                   ELSE 'upcoming' END AS state
       FROM school_groups g
       CROSS JOIN t
       CROSS JOIN LATERAL jsonb_array_elements(g.schedule) AS slot
       JOIN teachers tc ON tc.id = g.teacher_id
       JOIN users u ON u.id = tc.user_id
       LEFT JOIN groups ag ON ag.id = g.admin_group_id
       LEFT JOIN rooms rm ON rm.id = ag.room_id
       LEFT JOIN lesson_plans l ON l.group_id = g.id AND l.lesson_date = $1::date
       LEFT JOIN users tb ON tb.id = l.attendance_by
       WHERE g.admin_group_id IS NOT NULL AND (slot->>'day_of_week')::int = extract(isodow FROM $1::date)::int
         AND g.filial_id = ANY($3::int[])
         AND ${groupOwnerSql('ag', owner)}
         AND EXISTS (SELECT 1 FROM school_students s WHERE s.group_id = g.id AND s.is_active = true)
       ORDER BY (l.attendance_at IS NOT NULL), (slot->>'start_time')::time, g.name`,
      [day, graceMinutes, scope.ids],
    );
  }

  /** Davomat varag'i: guruh o'quvchilari va joriy belgilar (birinchi marta hamma "keldi"). */
  async sheet(groupId: number, date: string, scope: FilialScope) {
    await this.checkDate(date);
    await this.assertGroup(groupId, scope);
    await generateLessonPlans(this.dataSource, groupId, date, 0);
    const [lesson] = await this.dataSource.query(`SELECT id, topic FROM lesson_plans WHERE group_id = $1 AND lesson_date = $2::date`, [groupId, date]);
    if (!lesson) throw new NotFoundException('Bu sana uçun dars topilmadi.');
    const students = await this.dataSource.query(
      `SELECT s.id, s.full_name AS "fullName", COALESCE(e.attendance, 'present') AS attendance, (e.id IS NOT NULL) AS "marked"
       FROM school_students s LEFT JOIN lesson_journal_entries e ON e.lesson_id = $1 AND e.student_id = s.id
       WHERE s.group_id = $2 AND s.is_active = true ORDER BY s.full_name`,
      [lesson.id, groupId],
    );
    return { lessonId: lesson.id as number, topic: lesson.topic as string, students };
  }

  /** Menejer/superadmin davomatni oladi: faqat davomat belgilari yoziladi (baholarga tegmaydi). */
  async save(dto: SaveSheetDto, actor: Actor, scope: FilialScope) {
    await this.assertGroup(dto.groupId, scope);
    await this.checkDate(dto.date);
    await generateLessonPlans(this.dataSource, dto.groupId, dto.date, 0);
    const [lesson] = await this.dataSource.query(`SELECT id FROM lesson_plans WHERE group_id = $1 AND lesson_date = $2::date`, [dto.groupId, dto.date]);
    if (!lesson) throw new NotFoundException('Bu sana uçun dars topilmadi.');
    const ids = new Set(dto.entries.map((entry) => entry.studentId));
    if (ids.size !== dto.entries.length) throw new BadRequestException('Öquvçi takrorlangan.');
    const roster: { id: number }[] = await this.dataSource.query(`SELECT id FROM school_students WHERE group_id = $1 AND is_active = true`, [dto.groupId]);
    const rosterIds = new Set(roster.map((row) => Number(row.id)));
    if (dto.entries.some((entry) => !rosterIds.has(entry.studentId))) throw new BadRequestException('Öquvçi bu guruhga biriktirilmagan.');
    if (rosterIds.size !== ids.size) throw new BadRequestException('Guruhning barça öquvçisi uçun davomat belgilang.');

    await this.dataSource.transaction(async (manager) => {
      for (const entry of dto.entries) {
        await manager.query(
          `INSERT INTO lesson_journal_entries (lesson_id, student_id, attendance, late_marked_at) VALUES ($1, $2, $3, CASE WHEN $3 = 'late' THEN now() END)
           ON CONFLICT (lesson_id, student_id) DO UPDATE SET
             late_marked_at = ${lateMarkedAtSql()},
             attendance = EXCLUDED.attendance,
             lesson_grade = CASE WHEN EXCLUDED.attendance = 'absent' THEN NULL ELSE lesson_journal_entries.lesson_grade END,
             conduct_grade = CASE WHEN EXCLUDED.attendance = 'absent' THEN NULL ELSE lesson_journal_entries.conduct_grade END,
             updated_at = now()`,
          [lesson.id, entry.studentId, entry.attendance],
        );
      }
      await markAttendanceTaken(manager, lesson.id, actor.sub, actor.role);
      await applyLateRule(manager, lesson.id);
      await syncMakeups(manager, lesson.id);
      await manager.query(
        `INSERT INTO user_notifications (user_id, kind, title, body)
         SELECT tc.user_id, 'attendance_taken', $2, $3 FROM lesson_plans l JOIN school_groups g ON g.id = l.group_id JOIN teachers tc ON tc.id = g.teacher_id WHERE l.id = $1`,
        [lesson.id, 'Davomat sizning örningizga olindi', `${dto.date} dagi darsingiz davomati olindi. Jurnalda baholarni töldirişingiz mumkin.`],
      );
    });
    return { saved: true };
  }
}
