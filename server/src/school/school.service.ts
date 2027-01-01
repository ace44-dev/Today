import { writeFilial } from '../filials/current-filial.js';
import type { FilialScope } from '../filials/filial-scope.js';
import { userInScope } from '../filials/user-scope.js';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { syncMakeups } from '../makeups/makeups-sync.js';
import { markAttendanceTaken } from '../attendance/attendance-mark.js';
import { attendanceColumnsSql, attendanceWindowOf, getGraceMinutes } from '../attendance/attendance-window.js';
import { applyLateRule, lateMarkedAtSql } from '../attendance/late-rule.js';
import { phoneDay, phoneStateOf, type PhoneReason } from '../attendance/phone-box.js';
import { DataSource } from 'typeorm';
import * as bcrypt from 'bcryptjs';
import { generateLessonPlans, LESSON_WINDOW_DAYS } from './lesson-plan-generator.js';
import { StudentService } from '../student/student.service.js';
import { UploadsService } from '../uploads/uploads.service.js';
import { PushService } from '../push/push.service.js';
import {
  CreateLessonPlanDto,
  CreateSchoolGroupDto,
  CreateSchoolStudentDto,
  CreateTeacherDto,
  SaveLessonJournalDto,
} from './dto/school.dto.js';

const isIsoDate = (value: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
};

@Injectable()
export class SchoolService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly studentService: StudentService,
    private readonly uploads: UploadsService,
    private readonly push: PushService,
  ) {}

  async adminBootstrap(scope: FilialScope) {
    const ids = scope.ids;
    const [teachers, groups, lessonPlans, completedIntakes] = await Promise.all([
      this.dataSource.query(
        `SELECT t.id, u.full_name AS "fullName", u.email
         FROM teachers t JOIN users u ON u.id = t.user_id
         WHERE ${userInScope('u', '$1', scope)} ORDER BY u.full_name`,
        [ids],
      ),
      this.dataSource.query(`
        SELECT g.id, g.name, s.name AS "schoolName", f.name AS "filialName",
               t.id AS "teacherId", u.full_name AS "teacherName", g.schedule,
               (SELECT count(*)::int FROM school_students s WHERE s.group_id = g.id AND s.is_active = true) AS "studentCount"
        FROM school_groups g
        JOIN teachers t ON t.id = g.teacher_id
        JOIN users u ON u.id = t.user_id
        JOIN filials f ON f.id = g.filial_id
        JOIN schools s ON s.id = f.school_id
        WHERE g.filial_id = ANY($1::int[])
        ORDER BY g.name
      `, [ids]),
      this.dataSource.query(`
        SELECT l.id, l.group_id AS "groupId", g.name AS "groupName", l.lesson_date AS "lessonDate", l.topic
        FROM lesson_plans l JOIN school_groups g ON g.id = l.group_id
        WHERE l.lesson_date >= CURRENT_DATE AND l.lesson_date < CURRENT_DATE + INTERVAL '30 days'
          AND g.filial_id = ANY($1::int[])
        ORDER BY l.lesson_date, g.name LIMIT 50
      `, [ids]),
      this.dataSource.query(`
        SELECT i.id, i.full_name AS "fullName", i.grade,
               i.test_results AS "testResults", i.created_at AS "createdAt"
        FROM student_intakes i
        WHERE i.exam_status = 'completed' AND i.filial_id = ANY($1::int[])
          AND NOT EXISTS (SELECT 1 FROM school_students ss WHERE ss.intake_id = i.id)
        ORDER BY i.created_at DESC
      `, [ids]),
    ]);
    return { teachers, groups, lessonPlans, completedIntakes };
  }

  async createTeacher(dto: CreateTeacherDto, scope: FilialScope) {
    const filialId = writeFilial(scope);
    const email = dto.email.trim().toLowerCase();
    const passwordHash = await bcrypt.hash(dto.password, 12);
    try {
      return await this.dataSource.transaction(async (manager) => {
        const [user] = await manager.query(
          `INSERT INTO users (full_name, email, password_hash, role, filial_id)
           VALUES ($1, $2, $3, 'teacher', $4)
           RETURNING id, full_name AS "fullName", email, role`,
          [dto.full_name.trim(), email, passwordHash, filialId],
        );
        const [teacher] = await manager.query(
          `INSERT INTO teachers (user_id) VALUES ($1) RETURNING id`,
          [user.id],
        );
        return { ...user, teacherId: teacher.id };
      });
    } catch (error) {
      if ((error as { code?: string }).code === '23505') {
        throw new ConflictException('Bu email bilan foydalanuvçi oldin yaratilgan.');
      }
      throw error;
    }
  }

  async createGroup(dto: CreateSchoolGroupDto, scope: FilialScope) {
    const filialId = writeFilial(scope);
    const teachers = await this.dataSource.query(
      `SELECT t.id FROM teachers t JOIN users u ON u.id = t.user_id WHERE t.id = $1 AND u.filial_id = $2`,
      [dto.teacher_id, filialId],
    );
    if (!teachers.length) throw new BadRequestException('Tanlangan öqituvçi topilmadi.');
    for (const slot of dto.schedule) {
      if (slot.end_time <= slot.start_time) {
        throw new BadRequestException('Dars tugaş vaqti boşlaniş vaqtidan keyin bölişi kerak.');
      }
    }
    const [group] = await this.dataSource.query(
      `INSERT INTO school_groups (name, teacher_id, filial_id, schedule)
       VALUES ($1, $2, $3, $4::jsonb)
       RETURNING id, name, teacher_id AS "teacherId", schedule`,
      [dto.name.trim(), dto.teacher_id, filialId, JSON.stringify(dto.schedule)],
    );
    return group;
  }

  async createStudent(groupId: number, dto: CreateSchoolStudentDto, scope: FilialScope) {
    const groupFilialId = await this.assertGroupInScope(groupId, scope);
    return this.dataSource.transaction(async (manager) => {
      let intake: { id: string; fullName: string; grade: string; testResults: Array<{ subject: string; score: number; total: number; reached_level: number }> } | undefined;
      if (dto.intake_id) {
        [intake] = await manager.query(`
          SELECT i.id, i.full_name AS "fullName", i.grade, i.test_results AS "testResults"
          FROM student_intakes i
          WHERE i.id = $1 AND i.exam_status = 'completed'
            AND i.filial_id = $2
            AND NOT EXISTS (SELECT 1 FROM school_students ss WHERE ss.intake_id = i.id)
          FOR UPDATE
        `, [dto.intake_id, groupFilialId]);
        if (!intake) throw new BadRequestException('Tanlangan qabul öquvçisi topilmadi yoki hali testi tugamagan.');
      }
      const testLevel = intake?.testResults?.length
        ? intake.testResults.map((result) => `${result.subject}: ${result.reached_level}-daraja`).join(' · ').slice(0, 120)
        : dto.admission_level?.trim() ?? '';
      const [student] = await manager.query(
        `INSERT INTO school_students (group_id, full_name, grade, admission_level, intake_id, filial_id)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id, group_id AS "groupId", full_name AS "fullName", grade, admission_level AS "admissionLevel", intake_id AS "intakeId"`,
        [groupId, intake?.fullName ?? dto.full_name.trim(), intake?.grade ?? dto.grade.trim(), testLevel, intake?.id ?? null, groupFilialId],
      );
      return student;
    });
  }

  async createLessonPlan(dto: CreateLessonPlanDto, managerId: number, scope: FilialScope) {
    await this.assertGroupInScope(dto.group_id, scope);
    const [lesson] = await this.dataSource.query(
      `INSERT INTO lesson_plans (group_id, lesson_date, topic, created_by)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (group_id, lesson_date)
       DO UPDATE SET topic = EXCLUDED.topic, updated_at = now()
       RETURNING id, group_id AS "groupId", lesson_date AS "lessonDate", topic`,
      [dto.group_id, dto.lesson_date, dto.topic.trim(), managerId],
    );
    return lesson;
  }

  async teacherDashboard(teacherId: number) {
    const [teacher] = await this.dataSource.query(
      `SELECT t.id, u.id AS "userId", u.full_name AS "fullName", u.email
       FROM teachers t JOIN users u ON u.id = t.user_id
       WHERE u.id = $1 AND u.role = 'teacher'`,
      [teacherId],
    );
    if (!teacher) throw new NotFoundException('Öqituvçi topilmadi.');
    // Jadval bo'yicha keyingi kunlar uchun dars rejalari (sinxronlangan guruhlar) doim tayyor turadi.
    const synced = await this.dataSource.query(
      `SELECT g.id FROM school_groups g JOIN teachers t ON t.id = g.teacher_id
       WHERE t.user_id = $1 AND g.admin_group_id IS NOT NULL`,
      [teacherId],
    );
    for (const row of synced) await generateLessonPlans(this.dataSource, row.id, null, LESSON_WINDOW_DAYS);
    const groups = await this.dataSource.query(`
      SELECT g.id, g.name, g.schedule, ag.subject AS subject, rm.name AS "roomName",
        (SELECT count(*)::int FROM school_students s WHERE s.group_id = g.id AND s.is_active = true) AS "studentCount",
        (SELECT round(avg(rating.value)::numeric, 1)
         FROM lesson_journal_entries e
         JOIN lesson_plans l ON l.id = e.lesson_id
         CROSS JOIN LATERAL (VALUES
           (e.lesson_grade, e.attendance <> 'absent'),
           (e.homework_grade, true),
           (e.conduct_grade, e.attendance <> 'absent')
         ) AS rating(value, eligible)
         WHERE l.group_id = g.id AND rating.value IS NOT NULL AND rating.eligible) AS "averageGrade",
        (SELECT min(l.lesson_date)::text FROM lesson_plans l WHERE l.group_id = g.id AND l.lesson_date >= CURRENT_DATE) AS "nextLessonDate"
      FROM school_groups g
      LEFT JOIN groups ag ON ag.id = g.admin_group_id
      LEFT JOIN rooms rm ON rm.id = ag.room_id
      JOIN teachers t ON t.id = g.teacher_id
      JOIN filials f ON f.id = g.filial_id
      JOIN schools s ON s.id = f.school_id
      WHERE t.user_id = $1 ORDER BY g.name
    `, [teacherId]);
    const upcomingLessons = await this.dataSource.query(`
      SELECT l.id, l.group_id AS "groupId", g.name AS "groupName",
             l.lesson_date::text AS "lessonDate", l.topic, g.schedule
      FROM lesson_plans l
      JOIN school_groups g ON g.id = l.group_id
      JOIN teachers t ON t.id = g.teacher_id
      WHERE t.user_id = $1
        AND l.lesson_date BETWEEN CURRENT_DATE AND CURRENT_DATE + INTERVAL '13 days'
      ORDER BY l.lesson_date, g.name
    `, [teacherId]);
    return { teacher, groups, upcomingLessons };
  }

  async teacherGroup(teacherId: number, groupId: number) {
    const group = await this.getTeacherGroup(teacherId, groupId);
    const [students, lessonPlans, metrics] = await Promise.all([
      this.dataSource.query(`
        SELECT s.id, s.full_name AS "fullName", s.grade, s.admission_level AS "admissionLevel",
               coalesce(i.test_results, '[]'::jsonb) AS "admissionTestResults",
               (SELECT round(avg(rating.value)::numeric, 1)
                FROM lesson_journal_entries e
                CROSS JOIN LATERAL (VALUES
                  (e.lesson_grade, e.attendance <> 'absent'),
                  (e.homework_grade, true),
                  (e.conduct_grade, e.attendance <> 'absent')
                ) AS rating(value, eligible)
                WHERE e.student_id = s.id AND rating.value IS NOT NULL AND rating.eligible) AS "averageGrade",
               (SELECT count(*)::int FROM lesson_journal_entries e
                WHERE e.student_id = s.id AND e.attendance IN ('present', 'late')) AS "attendedLessons",
               (SELECT count(*)::int FROM lesson_journal_entries e
                WHERE e.student_id = s.id) AS "journalCount"
        FROM school_students s LEFT JOIN student_intakes i ON i.id = s.intake_id
        WHERE s.group_id = $1 AND s.is_active = true ORDER BY s.full_name
      `, [groupId]),
      this.dataSource.query(`
        SELECT id, lesson_date::text AS "lessonDate", topic, homework
        FROM lesson_plans WHERE group_id = $1
        ORDER BY lesson_date DESC
      `, [groupId]),
      this.dataSource.query(`
        SELECT round(avg(rating.value)::numeric, 1) AS "averageGrade",
               count(DISTINCT e.id) FILTER (WHERE e.attendance = 'absent')::int AS "absentCount",
               count(DISTINCT e.id) FILTER (WHERE e.conduct_grade <= 2)::int AS "issueCount"
        FROM lesson_journal_entries e JOIN lesson_plans l ON l.id = e.lesson_id
        CROSS JOIN LATERAL (VALUES
          (e.lesson_grade, e.attendance <> 'absent'),
          (e.homework_grade, true),
          (e.conduct_grade, e.attendance <> 'absent')
        ) AS rating(value, eligible)
        WHERE l.group_id = $1 AND (rating.value IS NULL OR rating.eligible)
      `, [groupId]),
    ]);
    return { group, students, lessonPlans, metrics: metrics[0] };
  }

  async lessonJournal(teacherId: number, groupId: number, lessonDate: string) {
    await this.getTeacherGroup(teacherId, groupId);
    if (isIsoDate(lessonDate)) await generateLessonPlans(this.dataSource, groupId, lessonDate, 0);
    const plans = await this.dataSource.query(`
      SELECT l.id, l.topic, l.homework, l.material_url AS "materialUrl", l.material_name AS "materialName",
        ${attendanceColumnsSql()}
      FROM lesson_plans l JOIN school_groups g ON g.id = l.group_id WHERE l.group_id = $1 AND l.lesson_date = $2
    `, [groupId, lessonDate]);
    const grace = await getGraceMinutes(this.dataSource);
    const lessonRow = plans[0]
      ? (({ attendanceAt, attendanceRole, startsAt, deadlineAt, expired, ...rest }) => ({ ...rest, attendance: attendanceWindowOf({ attendanceAt, attendanceRole, startsAt, deadlineAt, expired }, grace) }))(plans[0])
      : null;
    const students = await this.dataSource.query(`
      SELECT s.id AS "studentId", s.full_name AS "fullName", s.grade,
             e.lesson_grade AS "lessonGrade", e.homework_grade AS "homeworkGrade",
             e.conduct_grade AS "conductGrade", coalesce(e.attendance, 'present') AS attendance,
             coalesce(e.note, '') AS note,
             hs.answer AS "submissionAnswer", hs.file_url AS "submissionFileUrl",
             ph.handed_at AS "phoneHandedAt", ph.reason AS "phoneReason",
             i.has_phone AS "hasPhone", i.brings_phone AS "bringsPhone"
      FROM school_students s
      LEFT JOIN lesson_journal_entries e ON e.student_id = s.id AND e.lesson_id = $2
      LEFT JOIN homework_submissions hs ON hs.student_id = s.id AND hs.lesson_id = $2
      LEFT JOIN phone_handins ph ON ph.student_id = s.id AND ph.day = $3::date
      LEFT JOIN student_intakes i ON i.id = s.intake_id
      WHERE s.group_id = $1 AND s.is_active = true ORDER BY s.full_name
    `, [groupId, plans[0]?.id ?? -1, isIsoDate(lessonDate) ? lessonDate : phoneDay()]);
    // Telefon qutisi faqat bugungi dars uchun: holatni kelganlik belgisidan qat'i nazar hisoblaymiz (o'qituvchi davomatni o'zgartirsa, ekran o'zi yangilaydi).
    const isToday = lessonDate === phoneDay();
    return {
      lesson: lessonRow,
      students: students.map(({ phoneHandedAt, phoneReason, hasPhone, bringsPhone, ...row }: Record<string, unknown>) => ({
        ...row,
        phone: isToday
          ? { state: phoneStateOf({ attendance: 'present', handedAt: phoneHandedAt, reason: phoneReason as string | null, hasPhone: hasPhone as boolean | null, bringsPhone: bringsPhone as boolean | null }), handedAt: phoneHandedAt ?? null }
          : null,
      })),
    };
  }

  async lessonJournalRange(teacherId: number, groupId: number, fromDate: string, toDate: string) {
    await this.getTeacherGroup(teacherId, groupId);
    const validDate = (value: string) => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
      const parsed = new Date(`${value}T00:00:00Z`);
      return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
    };
    if (!validDate(fromDate) || !validDate(toDate) || fromDate > toDate) {
      throw new BadRequestException('Jurnal sanalari notöğri.');
    }
    const lessons = await this.dataSource.query(`
      SELECT l.id, l.lesson_date::text AS "lessonDate", l.topic, l.homework, l.unit_id AS "unitId",
        ${attendanceColumnsSql()},
        coalesce(
          json_agg(json_build_object(
            'studentId', s.id,
            'fullName', s.full_name,
            'lessonGrade', e.lesson_grade,
            'homeworkGrade', e.homework_grade,
            'conductGrade', e.conduct_grade,
            'attendance', e.attendance,
            'note', e.note
          ) ORDER BY s.full_name) FILTER (WHERE s.id IS NOT NULL),
          '[]'::json
        ) AS entries
      FROM lesson_plans l
      JOIN school_groups g ON g.id = l.group_id
      LEFT JOIN lesson_journal_entries e ON e.lesson_id = l.id
      LEFT JOIN school_students s ON s.id = e.student_id AND s.is_active = true
      WHERE l.group_id = $1 AND l.lesson_date BETWEEN $2 AND $3
      GROUP BY l.id, g.schedule
      ORDER BY l.lesson_date
    `, [groupId, fromDate, toDate]);
    const grace = await getGraceMinutes(this.dataSource);
    return {
      lessons: lessons.map((row: Record<string, unknown> & { attendanceAt: never; attendanceRole: never; startsAt: never; deadlineAt: never; expired: never }) => {
        const { attendanceAt, attendanceRole, startsAt, deadlineAt, expired, ...lesson } = row;
        return { ...lesson, attendance: attendanceWindowOf({ attendanceAt, attendanceRole, startsAt, deadlineAt, expired }, grace) };
      }),
    };
  }

  async saveLessonJournal(teacherId: number, groupId: number, dto: SaveLessonJournalDto) {
    await this.getTeacherGroup(teacherId, groupId);
    if (isIsoDate(dto.lesson_date)) await generateLessonPlans(this.dataSource, groupId, dto.lesson_date, 0);
    const plans = await this.dataSource.query(
      `SELECT l.id, l.material_url, ${attendanceColumnsSql()}
       FROM lesson_plans l JOIN school_groups g ON g.id = l.group_id WHERE l.group_id = $1 AND l.lesson_date = $2`,
      [groupId, dto.lesson_date],
    );
    const lesson = plans[0];
    if (!lesson) throw new BadRequestException('Bu sana uçun dars rejasini menejer hali kiritmagan.');
    // Davomatni o'qituvchi dars boshlanganidan keyin belgilangan daqiqa ichida olishi kerak, keyin uni menejer oladi.
    const window = attendanceWindowOf(lesson, await getGraceMinutes(this.dataSource));
    if (window.state === 'locked') {
      throw new ConflictException(`Davomat vaqti ötgan: dars boşlanganidan ${window.graceMinutes} daqiqa içida olinişi kerak edi. Davomatni menejer oladi, şundan keyin baholarni töldirişingiz mumkin.`);
    }
    // Davomatni menejer olgan bo'lsa, o'qituvchi uni o'zgartira olmaydi (baho va vazifa o'zgaradi).
    if (window.state === 'taken_by_staff') {
      const existing: { student_id: number; attendance: string }[] = await this.dataSource.query(
        `SELECT student_id, attendance FROM lesson_journal_entries WHERE lesson_id = $1`, [lesson.id],
      );
      const fixed = new Map(existing.map((row) => [Number(row.student_id), row.attendance as 'present' | 'absent' | 'late']));
      dto = { ...dto, entries: dto.entries.map((entry) => ({ ...entry, attendance: fixed.get(entry.student_id) ?? entry.attendance })) };
    }
    const uniqueStudentIds = new Set(dto.entries.map((entry) => entry.student_id));
    if (uniqueStudentIds.size !== dto.entries.length) throw new BadRequestException('Jurnalda öquvçi takrorlangan.');
    const roster = await this.dataSource.query(
      `SELECT id FROM school_students WHERE group_id = $1 AND is_active = true`,
      [groupId],
    );
    const rosterIds = new Set<number>(roster.map((student: { id: number }) => Number(student.id)));
    if (dto.entries.some((entry) => !rosterIds.has(entry.student_id))) {
      throw new BadRequestException('Tanlangan öquvçi bu guruhga biriktirilmagan.');
    }

    const before = await this.push.snapshotLesson(lesson.id);
    await this.dataSource.transaction(async (manager) => {
      await manager.query(
        `UPDATE lesson_plans SET homework = $2, updated_at = now() WHERE id = $1`,
        [lesson.id, dto.homework.trim()],
      );
      if (dto.materialUrl !== undefined) {
        await manager.query(
          `UPDATE lesson_plans SET material_url = $2, material_name = $3 WHERE id = $1`,
          [lesson.id, dto.materialUrl || null, dto.materialUrl ? (dto.materialName ?? '').trim() : ''],
        );
      }
      for (const entry of dto.entries) {
        await manager.query(`
          INSERT INTO lesson_journal_entries (lesson_id, student_id, lesson_grade, homework_grade, conduct_grade, attendance, note, late_marked_at)
          VALUES ($1, $2, $3, $4, $5, $6, $7, CASE WHEN $6 = 'late' THEN now() END)
          ON CONFLICT (lesson_id, student_id) DO UPDATE SET
            late_marked_at = ${lateMarkedAtSql()},
            lesson_grade = EXCLUDED.lesson_grade,
            homework_grade = EXCLUDED.homework_grade,
            conduct_grade = EXCLUDED.conduct_grade,
            attendance = EXCLUDED.attendance,
            note = EXCLUDED.note,
            updated_at = now()
        `, [
          lesson.id,
          entry.student_id,
          entry.attendance === 'absent' ? null : entry.lesson_grade ?? null,
          entry.homework_grade ?? null,
          entry.attendance === 'absent' ? null : entry.conduct_grade ?? null,
          entry.attendance,
          entry.note.trim(),
        ]);
      }
      await this.studentService.awardJournalCoins(manager, lesson.id, dto.entries);
      // Darsning yarmidan ko'piga kechikkan — kelmadi; kelmagan o'quvchining darsi darhol support teacherning "Qoldirilgan darslar" bo'limiga tushadi.
      await applyLateRule(manager, lesson.id);
      await syncMakeups(manager, lesson.id);
      await markAttendanceTaken(manager, lesson.id, teacherId, 'teacher');
    });
    if (dto.materialUrl !== undefined && (dto.materialUrl || null) !== lesson.material_url) {
      await this.uploads.remove(lesson.material_url);
    }
    // Bildirishnoma javobni kechiktirmaydi va xatosi saqlashni buzmaydi.
    void this.push.journalSaved(lesson.id, groupId, before, dto.homework, dto.entries);
    return { saved: true };
  }

  async teacherStudent(teacherId: number, studentId: number) {
    const rows = await this.dataSource.query(`
      SELECT s.id, s.full_name AS "fullName", s.grade, s.admission_level AS "admissionLevel",
             coalesce(i.test_results, '[]'::jsonb) AS "admissionTestResults",
             g.id AS "groupId", g.name AS "groupName"
      FROM school_students s
      JOIN school_groups g ON g.id = s.group_id
      JOIN teachers t ON t.id = g.teacher_id
      LEFT JOIN student_intakes i ON i.id = s.intake_id
      WHERE s.id = $1 AND t.user_id = $2 AND s.is_active = true
    `, [studentId, teacherId]);
    const student = rows[0];
    if (!student) throw new NotFoundException('Öquvçi topilmadi.');
    const history = await this.dataSource.query(`
      SELECT l.lesson_date::text AS "lessonDate", l.topic,
             e.lesson_grade AS "lessonGrade", e.homework_grade AS "homeworkGrade",
             e.conduct_grade AS "conductGrade", e.attendance, e.note
      FROM lesson_journal_entries e JOIN lesson_plans l ON l.id = e.lesson_id
      WHERE e.student_id = $1 ORDER BY l.lesson_date DESC
    `, [studentId]);
    return { student, history };
  }

  /** Guruh ko'rinadigan filialda ekanini tekshiradi va uning filialini qaytaradi. */
  private async assertGroupInScope(groupId: number, scope: FilialScope): Promise<number> {
    const groups = await this.dataSource.query('SELECT filial_id AS "filialId" FROM school_groups WHERE id = $1 AND filial_id = ANY($2::int[])', [groupId, scope.ids]);
    if (!groups.length) throw new NotFoundException('Guruh topilmadi.');
    return groups[0].filialId as number;
  }

  /**
   * Telefon qutisi: o'qituvchi bugungi darsda telefon topshirmagan o'quvchining sababini belgilaydi.
   * reason = null — belgini olib tashlaydi. Topshirgan o'quvchiga tegilmaydi (handed_at o'zgarmaydi).
   */
  async setPhoneReason(teacherId: number, groupId: number, studentId: number, reason: PhoneReason | null) {
    await this.getTeacherGroup(teacherId, groupId);
    const [student] = await this.dataSource.query(
      `SELECT id FROM school_students WHERE id = $1 AND group_id = $2 AND is_active = true`, [studentId, groupId],
    );
    if (!student) throw new BadRequestException('Tanlangan öquvçi bu guruhga biriktirilmagan.');
    const day = phoneDay();
    const [row] = await this.dataSource.query(`
      INSERT INTO phone_handins (student_id, day, reason, reason_by, reason_at) VALUES ($1, $2, $3, $4, now())
      ON CONFLICT (student_id, day) DO UPDATE SET reason = EXCLUDED.reason, reason_by = EXCLUDED.reason_by, reason_at = now()
      RETURNING handed_at AS "handedAt", reason
    `, [studentId, day, reason, teacherId]);
    return {
      state: phoneStateOf({ attendance: 'present', handedAt: row.handedAt, reason: row.reason, hasPhone: null, bringsPhone: null }),
      handedAt: row.handedAt ?? null,
    };
  }

  private async getTeacherGroup(teacherId: number, groupId: number) {
    const groups = await this.dataSource.query(`
      SELECT g.id, g.name, g.schedule
      FROM school_groups g
      JOIN teachers t ON t.id = g.teacher_id
      JOIN filials f ON f.id = g.filial_id
      JOIN schools s ON s.id = f.school_id
      WHERE g.id = $1 AND t.user_id = $2
    `, [groupId, teacherId]);
    if (!groups[0]) throw new NotFoundException('Guruh topilmadi yoki sizga biriktirilmagan.');
    return groups[0];
  }
}
