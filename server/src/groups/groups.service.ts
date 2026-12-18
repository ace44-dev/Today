import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import { writeFilial } from '../filials/current-filial.js';
import type { FilialScope } from '../filials/filial-scope.js';
import { likeTerm, queryPaged, WhereBuilder, type PageParams } from '../common/pagination.js';
import { returnedRows } from '../common/returned-rows.js';
import { CreateGroupDto, RemoveGroupMemberDto, UpdateGroupDto } from './dto/group.dto.js';
import { DEPARTURE_REASONS } from './departure-reasons.js';
import { refreshLessonPlans } from '../school/lesson-plan-generator.js';
import { buildTeacherNotice } from './teacher-notice.js';
import { issueStudentCredentials, type StudentCredentials } from '../students/student-credentials.js';

const SELECT = `
  SELECT g.id, g.filial_id AS "filialId", g.name, g.subject, g.level, g.capacity, g.monthly_fee::float8 AS "monthlyFee",
         g.room_id AS "roomId", r.name AS "roomName",
         g.teacher_user_id AS "teacherId", t.full_name AS "teacherName",
         g.schedule, g.is_active AS "isActive", g.created_at AS "createdAt",
         (SELECT COUNT(*)::int FROM group_members m WHERE m.group_id = g.id) AS "memberCount"
  FROM groups g
  LEFT JOIN rooms r ON r.id = g.room_id
  LEFT JOIN users t ON t.id = g.teacher_user_id`;

@Injectable()
export class GroupsService {
  constructor(private readonly dataSource: DataSource) {}

  list(
    filters: {
      q?: string;
      subject?: string;
      level?: number;
      active?: boolean;
      paging?: PageParams | null;
    },
    scope: FilialScope,
  ) {
    const where = new WhereBuilder()
      .add((p) => `g.filial_id = ANY(${p}::int[])`, scope.ids)
      .add((p) => `g.subject = ${p}`, filters.subject)
      .add((p) => `g.level = ${p}::int`, filters.level)
      .add((p) => `g.is_active = ${p}::boolean`, filters.active)
      .add(
        (p) => `(lower(g.name) LIKE ${p} OR lower(g.subject) LIKE ${p} OR lower(r.name) LIKE ${p})`,
        likeTerm(filters.q),
      );
    return queryPaged(this.dataSource, {
      select: SELECT,
      countFrom: 'SELECT COUNT(*)::int AS n FROM groups g LEFT JOIN rooms r ON r.id = g.room_id LEFT JOIN users t ON t.id = g.teacher_user_id',
      where,
      orderBy: 'g.is_active DESC, g.subject, g.level, g.name, g.id',
      paging: filters.paging ?? null,
    });
  }

  async findOne(id: number) {
    const rows = await this.dataSource.query(`${SELECT} WHERE g.id = $1`, [id]);
    if (!rows[0]) throw new NotFoundException('Guruh topilmadi.');

    const members = await this.dataSource.query(
      `SELECT s.id, s.full_name AS "fullName", s.phone1, s.grade, s.status,
              m.joined_at AS "joinedAt"
       FROM group_members m
       JOIN student_intakes s ON s.id = m.student_id
       WHERE m.group_id = $1
       ORDER BY s.full_name`,
      [id],
    );
    return { ...rows[0], members };
  }

  /** Guruhga biriktirish mumkin bo'lgan faol o'qituvchilar. */
  teachers(scope: FilialScope) {
    return this.dataSource.query(
      `SELECT id, full_name AS "fullName" FROM users WHERE role = 'teacher' AND is_active = true AND filial_id = ANY($1::int[]) ORDER BY full_name`,
      [scope.ids],
    );
  }

  /** O'qituvchi va xona guruh bilan bir filialda bo'lishi shart. */
  private async assertTeacher(teacherId: number | null | undefined, filialId: number) {
    if (teacherId === undefined || teacherId === null) return;
    const rows = await this.dataSource.query(
      `SELECT 1 FROM users WHERE id = $1 AND role = 'teacher' AND is_active = true AND filial_id = $2`,
      [teacherId, filialId],
    );
    if (!rows.length) throw new BadRequestException('Tanlangan öqituvçi topilmadi.');
  }

  private async assertRoom(roomId: number | null | undefined, filialId: number) {
    if (roomId === undefined || roomId === null) return;
    const rows = await this.dataSource.query(`SELECT 1 FROM rooms WHERE id = $1 AND filial_id = $2`, [roomId, filialId]);
    if (!rows.length) throw new BadRequestException('Tanlangan sinf topilmadi.');
  }

  /** Kunlar takrorlanmasligi va tugash vaqti boshlanishdan keyin bo'lishi shart; kun/vaqt bo'yicha tartiblanadi. */
  private normalizeSchedule(schedule: { day_of_week: number; start_time: string; end_time: string }[] | undefined) {
    if (!schedule) return undefined;
    const days = new Set<number>();
    for (const slot of schedule) {
      if (slot.end_time <= slot.start_time) {
        throw new BadRequestException('Dars tugaş vaqti boşlaniş vaqtidan keyin bölişi kerak.');
      }
      if (days.has(slot.day_of_week)) throw new BadRequestException('Bir kun jadvalda ikki marta kiritilgan.');
      days.add(slot.day_of_week);
    }
    return [...schedule]
      .sort((a, b) => a.day_of_week - b.day_of_week)
      .map(({ day_of_week, start_time, end_time }) => ({ day_of_week, start_time, end_time }));
  }

  async create(dto: CreateGroupDto, scope: FilialScope) {
    const filialId = writeFilial(scope);
    await this.assertTeacher(dto.teacherId, filialId);
    await this.assertRoom(dto.roomId, filialId);
    const schedule = this.normalizeSchedule(dto.schedule) ?? [];
    const [setting] = await this.dataSource.query(
      `SELECT value FROM settings WHERE key = 'defaultGroupCapacity'`,
    );
    const defaultCapacity = Number(setting?.value);
    const rows = await this.dataSource.query(
      `INSERT INTO groups (name, subject, level, capacity, room_id, monthly_fee, teacher_user_id, schedule, filial_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9) RETURNING id`,
      [
        dto.name.trim(),
        dto.subject.trim(),
        dto.level,
        dto.capacity ?? (defaultCapacity > 0 ? defaultCapacity : 15),
        dto.roomId ?? null,
        dto.monthlyFee ?? 0,
        dto.teacherId ?? null,
        JSON.stringify(schedule),
        filialId,
      ],
    );
    const id = rows[0].id as number;
    if (dto.teacherId) await this.dataSource.transaction((manager) => this.syncJournalMembers(manager, id));
    return this.findOne(id);
  }

  async update(id: number, dto: UpdateGroupDto) {
    const current = await this.findOne(id);
    await this.assertTeacher(dto.teacherId, current.filialId);
    await this.assertRoom(dto.roomId, current.filialId);
    const schedule = this.normalizeSchedule(dto.schedule) ?? current.schedule ?? [];
    const capacity = dto.capacity ?? current.capacity;
    if (capacity < current.memberCount) {
      throw new BadRequestException(
        'Siğim guruhdagi öquvçilar sonidan kam bölişi mumkin emas.',
      );
    }
    await this.dataSource.transaction(async (manager) => {
      await manager.query(
        `UPDATE groups
         SET name = $2, subject = $3, level = $4, capacity = $5, is_active = $6,
             room_id = $7, monthly_fee = $8, teacher_user_id = $9, schedule = $10::jsonb
         WHERE id = $1`,
        [
          id,
          dto.name?.trim() ?? current.name,
          dto.subject?.trim() ?? current.subject,
          dto.level ?? current.level,
          capacity,
          dto.isActive ?? current.isActive,
          dto.roomId === undefined ? current.roomId : dto.roomId,
          dto.monthlyFee ?? current.monthlyFee,
          dto.teacherId === undefined ? current.teacherId : dto.teacherId,
          JSON.stringify(schedule),
        ],
      );
      // O'qituvchi yoki nom o'zgarsa, o'qituvchi jurnali ham moslanadi (mavjud a'zolar qo'shiladi).
      await this.syncJournalMembers(manager, id);
    });
    return this.findOne(id);
  }

  /**
   * Guruhga o'quvchi qo'shadi. Menejer qo'shsa va o'quvchi panelida hali hisobi bo'lmasa, kirish kodi va parol yaratilib,
   * javobda BIR MARTA qaytadi (menejer o'quvchiga beradi). Boshqa rol (superadmin) qo'shsa parol yaratilmaydi, menejer keyin o'quvchi kartasidan yaratadi.
   */
  /**
   * Suhbatda kelishilgan oylik narx (chegirmali) va birinchi oy summasini yangi a'zoga ko'chiradi.
   * Faqat o'quvchining birinchi guruhiga qo'llanadi: boshqa kursi uchun guruhning oddiy narxi olinadi.
   * Birinchi oy summasi faqat guruhga qo'shilgan oy dars boshlanadigan oy bilan bir xil bo'lsa ko'chadi (aks holda to'liq oylik).
   */
  private async applyDealPricing(manager: EntityManager, groupId: number, studentId: string) {
    await manager.query(
      `UPDATE group_members m SET monthly_fee_override = s.deal_monthly, first_month_fee = CASE WHEN date_trunc('month', s.deal_start_date) = date_trunc('month', m.joined_at AT TIME ZONE 'Asia/Tashkent') THEN s.deal_first_month END,
           first_month_by = s.deal_by, first_month_at = s.deal_at
       FROM student_intakes s
       WHERE m.group_id = $1 AND m.student_id = $2 AND s.id = m.student_id
         AND s.deal_status = 'agreed' AND s.deal_monthly IS NOT NULL
         AND NOT EXISTS (SELECT 1 FROM group_members o WHERE o.student_id = m.student_id AND o.group_id <> m.group_id AND o.monthly_fee_override IS NOT NULL)`,
      [groupId, studentId],
    );
  }

  async addMember(groupId: number, studentId: string, actorRole?: string) {
    let credentials: (StudentCredentials & { fullName: string }) | null = null;
    await this.dataSource.transaction(async (manager) => {
      // Guruh qatorini qulflab, bir vaqtda sig'imdan oshib ketishining oldini olamiz.
      const [group] = await manager.query(
        `SELECT id, capacity, is_active, filial_id FROM groups WHERE id = $1 FOR UPDATE`,
        [groupId],
      );
      if (!group) throw new NotFoundException('Guruh topilmadi.');
      if (!group.is_active) {
        throw new BadRequestException('Guruh faol emas.');
      }

      const [student] = await manager.query(
        `SELECT id FROM student_intakes WHERE id = $1 AND filial_id = $2`,
        [studentId, group.filial_id],
      );
      if (!student) throw new NotFoundException('Öquvçi topilmadi.');

      const [{ count }] = await manager.query(
        `SELECT COUNT(*)::int AS count FROM group_members WHERE group_id = $1`,
        [groupId],
      );
      if (count >= group.capacity) {
        throw new BadRequestException('Guruhda böş joy qolmagan.');
      }

      const inserted = returnedRows(
        await manager.query(
          `INSERT INTO group_members (group_id, student_id)
           VALUES ($1, $2) ON CONFLICT DO NOTHING RETURNING student_id`,
          [groupId, studentId],
        ),
      );
      await this.syncJournalMembers(manager, groupId, studentId);
      if (actorRole === 'manager') credentials = await this.issueMemberCredentials(manager, studentId);
      if (inserted[0]) {
        await this.applyDealPricing(manager, groupId, studentId);
        await this.notifyTeacher(manager, groupId, studentId);
      }
      await manager.query(
        `UPDATE student_intakes SET status = 'grouped' WHERE id = $1`,
        [studentId],
      );
    });
    return { ...(await this.findOne(groupId)), credentials };
  }

  /** O'quvchining jurnal yozuvida kirish kodi bo'lmasa, kod va parol beradi (bor bo'lsa hech narsa o'zgarmaydi). */
  private async issueMemberCredentials(manager: EntityManager, intakeId: string): Promise<(StudentCredentials & { fullName: string }) | null> {
    const rows: { id: number; fullName: string; accessCode: string | null }[] = await manager.query(
      `SELECT id, full_name AS "fullName", access_code AS "accessCode" FROM school_students WHERE intake_id = $1 AND is_active = true ORDER BY id`,
      [intakeId],
    );
    if (rows.length === 0 || rows.some((row) => row.accessCode)) return null;
    const credentials = await issueStudentCredentials(manager, rows[0].id, rows[0].fullName);
    return { ...credentials, fullName: rows[0].fullName };
  }

  /**
   * Menejer guruhini o'qituvchi jurnalidagi guruh bilan moslaydi (yo'q bo'lsa yaratadi,
   * o'qituvchi/nom o'zgargan bo'lsa yangilaydi). O'qituvchi yo'q bo'lsa jurnal guruhi o'quvchilari yashiriladi.
   */
  private async syncJournalGroup(manager: EntityManager, groupId: number): Promise<number | null> {
    const [group] = await manager.query(
      `SELECT name, schedule, teacher_user_id AS "teacherUserId", filial_id AS "filialId" FROM groups WHERE id = $1`,
      [groupId],
    );
    const [existing] = await manager.query(`SELECT id FROM school_groups WHERE admin_group_id = $1`, [groupId]);
    if (!group?.teacherUserId) {
      if (existing) await manager.query(`UPDATE school_students SET is_active = false WHERE group_id = $1`, [existing.id]);
      return null;
    }
    await manager.query(`INSERT INTO teachers (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING`, [group.teacherUserId]);
    const [teacher] = await manager.query(`SELECT id FROM teachers WHERE user_id = $1`, [group.teacherUserId]);
    if (existing) {
      await manager.query(`UPDATE school_groups SET name = $2, teacher_id = $3, schedule = $4::jsonb, filial_id = $5 WHERE id = $1`,
        [existing.id, group.name, teacher.id, JSON.stringify(group.schedule ?? []), group.filialId],
      );
      await refreshLessonPlans(manager, existing.id);
      return existing.id;
    }
    const [created] = await manager.query(
      `INSERT INTO school_groups (name, teacher_id, filial_id, schedule, admin_group_id)
       VALUES ($1, $2, $5, $4::jsonb, $3) RETURNING id`,
      [group.name, teacher.id, groupId, JSON.stringify(group.schedule ?? []), group.filialId],
    );
    await refreshLessonPlans(manager, created.id);
    return created.id;
  }

  /** Guruh a'zolarini o'qituvchi jurnaliga qo'shadi (yoki qayta faollashtiradi). */
  private async syncJournalMembers(manager: EntityManager, groupId: number, onlyStudentId?: string) {
    const schoolGroupId = await this.syncJournalGroup(manager, groupId);
    if (!schoolGroupId) return;
    await manager.query(
      `INSERT INTO school_students (group_id, full_name, grade, admission_level, intake_id, filial_id)
       SELECT $2, i.full_name, COALESCE(i.grade, ''),
              COALESCE((SELECT left(r.subject || ': ' || r.reached_level || '-daraja', 120)
                        FROM jsonb_to_recordset(i.test_results) AS r(subject text, reached_level int)
                        WHERE r.subject = g.subject LIMIT 1), ''),
              i.id, g.filial_id
       FROM group_members m
       JOIN student_intakes i ON i.id = m.student_id
       JOIN groups g ON g.id = m.group_id
       WHERE m.group_id = $1 AND ($3::uuid IS NULL OR m.student_id = $3::uuid)
       ON CONFLICT (group_id, intake_id) WHERE intake_id IS NOT NULL DO UPDATE SET is_active = true`,
      [groupId, schoolGroupId, onlyStudentId ?? null],
    );
  }

  /** O'quvchi guruhga qo'shilganda guruh o'qituvchisiga ma'lumot, test natijasi va zaif mavzular boradi. */
  private async notifyTeacher(manager: EntityManager, groupId: number, studentId: string) {
    const [group] = await manager.query(
      `SELECT name, subject, level, teacher_user_id AS "teacherId" FROM groups WHERE id = $1`,
      [groupId],
    );
    if (!group) return;
    const [student] = await manager.query(
      `SELECT full_name AS "fullName", grade, test_results AS "testResults" FROM student_intakes WHERE id = $1`,
      [studentId],
    );
    // Moliyachi: birinchi oy summasini kiritishi kerak.
    await manager.query(
      `INSERT INTO user_notifications (user_id, kind, title, body)
       SELECT u.id, 'first_month_pending', $1, $2 FROM users u WHERE u.role = 'accountant' AND u.is_active
         AND u.filial_id = (SELECT filial_id FROM student_intakes WHERE id = $3)`,
      [`Birinçi oy: ${student.fullName}`, `${student.fullName} «${group.name}» guruhiga qöşildi. “Birinçi oy” bölimida birinçi oy tölov summasini tasdiqlang.`, studentId],
    );
    if (!group.teacherId) return;
    const [progress] = await manager.query(
      `SELECT (SELECT max(u.position)::int FROM school_groups sg
                 JOIN lesson_plans l ON l.group_id = sg.id AND l.lesson_date <= CURRENT_DATE
                 JOIN course_plan_units u ON u.id = l.unit_id WHERE sg.admin_group_id = $1) AS done,
              (SELECT count(*)::int FROM course_plans p JOIN course_plan_units u ON u.plan_id = p.id
                WHERE p.subject = $2 AND p.status = 'active') AS total,
              (SELECT u.title FROM school_groups sg
                 JOIN lesson_plans l ON l.group_id = sg.id AND l.lesson_date <= CURRENT_DATE
                 JOIN course_plan_units u ON u.id = l.unit_id WHERE sg.admin_group_id = $1
                ORDER BY u.position DESC LIMIT 1) AS "lastTitle"`,
      [groupId, group.subject],
    );
    const notice = buildTeacherNotice({
      groupName: group.name,
      subject: group.subject,
      level: group.level,
      studentName: student.fullName,
      grade: student.grade ?? '',
      results: student.testResults ?? [],
    });
    await manager.query(
      `INSERT INTO user_notifications (user_id, kind, title, body) VALUES ($1, 'student_added', $2, $3)`,
      [group.teacherId, notice.title, progress?.lastTitle
        ? `${notice.body}\nGuruh hozir «${progress.lastTitle}» mavzusida (${progress.done}/${progress.total}). Öquvçi şu mavzudan boşlaydi.`
        : notice.body],
    );
  }

  async removeMember(groupId: number, studentId: string, dto: RemoveGroupMemberDto, actorId?: number) {
    await this.dataSource.transaction(async (manager) => {
      const deleted = await manager.query(
        `DELETE FROM group_members WHERE group_id = $1 AND student_id = $2
         RETURNING student_id`,
        [groupId, studentId],
      );
      if (!returnedRows(deleted)[0]) throw new NotFoundException('Öquvçi guruhda yöq.');
      await manager.query(
        `INSERT INTO group_departures (group_id, student_id, reason, note, removed_by)
         VALUES ($1, $2, $3, $4, $5)`,
        [groupId, studentId, dto.reason, (dto.note ?? '').trim().slice(0, 300), actorId ?? null],
      );
      await manager.query(
        `UPDATE school_students SET is_active = false
         WHERE intake_id = $2 AND group_id IN (SELECT id FROM school_groups WHERE admin_group_id = $1)`,
        [groupId, studentId],
      );

      // Boshqa guruhi qolmasa, holati natijaga qarab qaytariladi.
      await manager.query(
        `UPDATE student_intakes s
         SET status = CASE WHEN jsonb_array_length(s.test_results) > 0
                           THEN 'tested' ELSE 'waiting' END
         WHERE s.id = $1
           AND NOT EXISTS (SELECT 1 FROM group_members WHERE student_id = $1)`,
        [studentId],
      );
    });
    return this.findOne(groupId);
  }

  /** Oxirgi `days` kunda guruhdan chiqarilganlar: sabab bo'yicha sonlar va ro'yxat. */
  async departures(days: number, scope: FilialScope) {
    const items: Array<{
      id: number; studentId: string; fullName: string; groupId: number; groupName: string;
      reason: string; note: string; removedBy: string | null; at: string;
    }> = await this.dataSource.query(
      `SELECT d.id, d.student_id AS "studentId", i.full_name AS "fullName", d.group_id AS "groupId",
              g.name AS "groupName", d.reason, d.note, u.full_name AS "removedBy", d.created_at AS at
       FROM group_departures d
       JOIN student_intakes i ON i.id = d.student_id
       JOIN groups g ON g.id = d.group_id
       LEFT JOIN users u ON u.id = d.removed_by
       WHERE d.created_at >= now() - ($1::int * interval '1 day') AND g.filial_id = ANY($2::int[])
       ORDER BY d.created_at DESC
       LIMIT 500`,
      [days, scope.ids],
    );
    const counts = new Map<string, number>();
    for (const item of items) counts.set(item.reason, (counts.get(item.reason) ?? 0) + 1);
    const byReason = Object.entries(DEPARTURE_REASONS)
      .map(([reason, label]) => ({ reason, label, count: counts.get(reason) ?? 0 }))
      .filter((row) => row.count > 0)
      .sort((a, b) => b.count - a.count);
    return { days, total: items.length, byReason, items };
  }
}

