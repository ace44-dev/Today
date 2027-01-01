import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import { writeFilial } from '../filials/current-filial.js';
import type { FilialScope } from '../filials/filial-scope.js';
import { likeTerm, queryPaged, WhereBuilder, type PageParams } from '../common/pagination.js';
import { returnedRows } from '../common/returned-rows.js';
import { CreateGroupDto, RemoveGroupMemberDto, UpdateGroupDto } from './dto/group.dto.js';
import { refreshLessonPlans } from '../school/lesson-plan-generator.js';
import { buildTeacherNotice } from './teacher-notice.js';
import { groupOwnerSql, isHeadManager, ownerColumn, type GroupOwner, type GroupOwnerRole } from './group-owner.js';
import { issueStudentCredentials, type StudentCredentials } from '../students/student-credentials.js';
import { settleLeadKpi } from '../sales/sales.service.js';
import { awardKpi } from '../kpi/kpi-rules.js';
import { ACTIVATE_MIN, FILLED_COUNT, GROUP_KPI_SINCE, canActivate } from '../kpi/kpi-staff-logic.js';
import { capacityError, DEFAULT_GROUP_CAPACITY, isGroupCapacity } from './group-capacity.js';

const SELECT = `
  SELECT g.id, g.filial_id AS "filialId", g.name, g.subject, g.level, g.capacity, g.monthly_fee::float8 AS "monthlyFee",
         g.room_id AS "roomId", r.name AS "roomName",
         g.teacher_user_id AS "teacherId", t.full_name AS "teacherName",
         g.manager_user_id AS "managerId", mu.full_name AS "managerName",
         g.accountant_user_id AS "accountantId", au.full_name AS "accountantName",
         g.schedule, g.is_active AS "isActive", g.created_at AS "createdAt", g.ended_at AS "endedAt", g.activated_at AS "activatedAt", g.result_deadline::text AS "resultDeadline",
         (SELECT COUNT(*)::int FROM group_members m WHERE m.group_id = g.id) AS "memberCount"
  FROM groups g
  LEFT JOIN rooms r ON r.id = g.room_id
  LEFT JOIN users t ON t.id = g.teacher_user_id
  LEFT JOIN users mu ON mu.id = g.manager_user_id
  LEFT JOIN users au ON au.id = g.accountant_user_id`;

@Injectable()
export class GroupsService {
  constructor(private readonly dataSource: DataSource) {}

  list(
    filters: {
      q?: string;
      subject?: string;
      level?: number;
      active?: boolean;
      pending?: boolean;
      paging?: PageParams | null;
    },
    scope: FilialScope,
    owner?: GroupOwner,
  ) {
    const where = new WhereBuilder()
      .add((p) => `g.filial_id = ANY(${p}::int[])`, scope.ids)
      .raw(groupOwnerSql('g', owner))
      .add((p) => `g.subject = ${p}`, filters.subject)
      .add((p) => `g.level = ${p}::int`, filters.level)
      .add((p) => `g.is_active = ${p}::boolean`, filters.pending ? undefined : filters.active)
      // "Yopilgan" — faqat haqiqatan yopilganlar; "Kutilayotgan" (hali ochilmagan) alohida filtr.
      .raw(filters.pending ? `NOT g.is_active AND g.ended_at IS NULL AND g.activated_at IS NULL`
        : filters.active === false ? `NOT (g.ended_at IS NULL AND g.activated_at IS NULL)` : '')
      .add(
        (p) => `(tt_fold(g.name) LIKE ${p} OR tt_fold(g.subject) LIKE ${p} OR tt_fold(r.name) LIKE ${p})`,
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

  /** Guruhga biriktiriladigan faol menejerlar va moliyachilar (tanlash ro'yxati uchun). */
  owners(scope: FilialScope) {
    return this.dataSource.query(
      `SELECT id, full_name AS "fullName", role, filial_id AS "filialId" FROM users
        WHERE role IN ('manager', 'accountant') AND is_active = true AND filial_id = ANY($1::int[])
        ORDER BY role, full_name`,
      [scope.ids],
    );
  }

  /** Biriktirilmagan guruhlarni filialdagi menejerlar va moliyachilar orasida teng taqsimlaydi (qo'lda biriktirilganlarga tegmaydi). */
  async distribute(scope: FilialScope, actor?: GroupOwner) {
    for (const filialId of scope.ids) await this.assertCanAssign(actor, filialId);
    let assigned = 0;
    for (const role of ['manager', 'accountant'] as GroupOwnerRole[]) {
      const column = ownerColumn(role);
      for (const filialId of scope.ids) {
        const people: { id: number }[] = await this.dataSource.query(
          `SELECT id FROM users WHERE role = $1 AND is_active = true AND filial_id = $2 ORDER BY id`,
          [role, filialId],
        );
        if (people.length < 2) continue;
        const groups: { id: number }[] = await this.dataSource.query(
          `SELECT id FROM groups WHERE filial_id = $1 AND is_active = true AND ${column} IS NULL ORDER BY id`,
          [filialId],
        );
        for (const [index, group] of groups.entries()) {
          await this.dataSource.query(`UPDATE groups SET ${column} = $2 WHERE id = $1`, [group.id, people[index % people.length].id]);
          assigned += 1;
        }
      }
    }
    return { assigned };
  }

  /** Menejer va moliyachini guruhlarga faqat superadmin yoki shu filial bosh menejeri biriktiradi. */
  async canAssign(actor: GroupOwner | undefined, filialId: number): Promise<boolean> {
    if (!actor || actor.role === 'superadmin' || actor.role === 'head_manager') return true;
    return actor.role === 'manager' && (await isHeadManager(this.dataSource, actor.userId, filialId));
  }

  private async assertCanAssign(actor: GroupOwner | undefined, filialId: number) {
    if (!(await this.canAssign(actor, filialId))) {
      throw new ForbiddenException('Menejer va moliyachini faqat filial bosh menejeri biriktiradi.');
    }
  }

  /** Menejer/moliyachi shu filialdagi faol xodim bo'lishi shart. */
  private async assertOwner(userId: number | null | undefined, role: GroupOwnerRole, filialId: number) {
    if (userId === undefined || userId === null) return;
    const rows = await this.dataSource.query(
      `SELECT 1 FROM users WHERE id = $1 AND role = $2 AND is_active = true AND filial_id = $3`,
      [userId, role, filialId],
    );
    if (!rows.length) throw new BadRequestException(role === 'manager' ? 'Tanlangan menejer topilmadi.' : 'Tanlangan moliyachi topilmadi.');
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

  async create(dto: CreateGroupDto, scope: FilialScope, actor?: GroupOwner) {
    const filialId = writeFilial(scope);
    // Menejer o'zi ochgan guruh avtomatik unga biriktiriladi (boshqasi tanlanmagan bo'lsa).
    if (dto.managerId !== undefined || dto.accountantId !== undefined) await this.assertCanAssign(actor, filialId);
    const managerId = dto.managerId === undefined && actor?.role === 'manager' ? actor.userId : dto.managerId;
    await this.assertOwner(managerId, 'manager', filialId);
    await this.assertOwner(dto.accountantId, 'accountant', filialId);
    await this.assertTeacher(dto.teacherId, filialId);
    await this.assertRoom(dto.roomId, filialId);
    const schedule = this.normalizeSchedule(dto.schedule) ?? [];
    const [setting] = await this.dataSource.query(
      `SELECT value FROM settings WHERE key = 'defaultGroupCapacity'`,
    );
    const defaultCapacity = Number(setting?.value);
    const capacity = dto.capacity ?? (isGroupCapacity(defaultCapacity) ? defaultCapacity : DEFAULT_GROUP_CAPACITY);
    const capacityProblem = capacityError(capacity);
    if (capacityProblem) throw new BadRequestException(capacityProblem);
    const rows = await this.dataSource.query(
      `INSERT INTO groups (name, subject, level, capacity, room_id, monthly_fee, teacher_user_id, schedule, filial_id, manager_user_id, accountant_user_id,
                           is_active, was_pending, activated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9, $10, $11, $12, NOT $12, CASE WHEN $12 THEN now() END) RETURNING id`,
      [
        dto.name.trim(),
        dto.subject.trim(),
        dto.level,
        capacity,
        dto.roomId ?? null,
        dto.monthlyFee ?? 0,
        dto.teacherId ?? null,
        JSON.stringify(schedule),
        filialId,
        managerId ?? null,
        dto.accountantId ?? null,
        dto.isActive ?? true,
      ],
    );
    const id = rows[0].id as number;
    if (managerId) await this.awardOpened(id, actor);
    if (dto.isActive === false && actor?.role === 'head_manager') {
      await awardKpi(this.dataSource, { userId: actor.userId, ruleKey: 'hm_group_waiting', refType: 'group', refId: id, label: `«${dto.name.trim()}» kutilayotgan guruhi yaratildi` });
    }
    if (dto.teacherId) await this.dataSource.transaction((manager) => this.syncJournalMembers(manager, id));
    return this.findOne(id);
  }

  async update(id: number, dto: UpdateGroupDto, actor?: GroupOwner) {
    const current = await this.findOne(id);
    if (dto.managerId !== undefined || dto.accountantId !== undefined) await this.assertCanAssign(actor, current.filialId);
    await this.assertOwner(dto.managerId, 'manager', current.filialId);
    await this.assertOwner(dto.accountantId, 'accountant', current.filialId);
    await this.assertTeacher(dto.teacherId, current.filialId);
    await this.assertRoom(dto.roomId, current.filialId);
    const schedule = this.normalizeSchedule(dto.schedule) ?? current.schedule ?? [];
    const capacity = dto.capacity ?? current.capacity;
    const capacityProblem = capacityError(capacity, current);
    if (capacityProblem) throw new BadRequestException(capacityProblem);
    const pending = !current.isActive && !current.endedAt && !current.activatedAt;
    const opening = pending && dto.isActive === true;
    if (opening && !canActivate(current.memberCount)) {
      throw new BadRequestException(`Kutilayotgan guruh kamida ${ACTIVATE_MIN} öquvçi bilan oçiladi (hozir ${current.memberCount} ta).`);
    }
    if (capacity < current.memberCount) {
      throw new BadRequestException(
        'Siğim guruhdagi öquvçilar sonidan kam bölişi mumkin emas.',
      );
    }
    await this.dataSource.transaction(async (manager) => {
      await manager.query(
        `UPDATE groups
         SET name = $2, subject = $3, level = $4, capacity = $5, is_active = $6,
             room_id = $7, monthly_fee = $8, teacher_user_id = $9, schedule = $10::jsonb,
             manager_user_id = $11, accountant_user_id = $12,
             -- Kutilayotgan guruh birinchi marta ochilganda: faollashtirish va tez to'ldirish KPI'si shu vaqtdan.
             activated_at = CASE WHEN $6 AND activated_at IS NULL AND ended_at IS NULL THEN now() ELSE activated_at END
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
          dto.managerId === undefined ? current.managerId : dto.managerId,
          dto.accountantId === undefined ? current.accountantId : dto.accountantId,
        ],
      );
      // O'qituvchi yoki nom o'zgarsa, o'qituvchi jurnali ham moslanadi (mavjud a'zolar qo'shiladi).
      await this.syncJournalMembers(manager, id);
    });
    // Bosh menejer KPI: menejeri yo'q yangi guruhga birinchi marta menejer biriktirdi (eski guruhlarda almashtirish KPI emas).
    if (dto.managerId && !current.managerId && new Date(current.createdAt) >= new Date(GROUP_KPI_SINCE)) await this.awardOpened(id, actor);
    if (opening) await this.awardActivated(id, current.name, current.filialId);
    return this.findOne(id);
  }

  /** Bosh menejer KPI: guruhga menejer biriktirdi (bir guruhga bir marta; qoida faqat bosh menejer roliga yozadi). */
  private async awardOpened(groupId: number, actor?: GroupOwner) {
    if (actor?.role !== 'head_manager') return;
    await awardKpi(this.dataSource, { userId: actor.userId, ruleKey: 'hm_group_opened', refType: 'group', refId: groupId, label: `Guruh #${groupId}: menejer biriktirildi` });
  }

  /** Bosh menejer KPI: kutilayotgan guruh kamida 7 a'zo bilan ochildi — shu paytdagi filial (yoki hamma filial) bosh menejerlariga. */
  private async awardActivated(groupId: number, name: string, filialId: number | null) {
    const heads: Array<{ id: number }> = await this.dataSource.query(
      `SELECT id FROM users WHERE role = 'head_manager' AND is_active AND (filial_id IS NULL OR filial_id = $1)`, [filialId]);
    for (const head of heads) {
      await awardKpi(this.dataSource, { userId: head.id, ruleKey: 'hm_group_activated', refType: 'group', refId: `${head.id}:${groupId}`, label: `«${name}» guruhi oçildi` });
    }
  }

  /** Kutilayotgan guruhlar (hali ochilmagan): sotuv va menejerlar ko'radi — kim, nechta o'quvchi, fan, vaqt. */
  async waiting(scope: FilialScope) {
    return this.dataSource.query(
      `SELECT g.id, g.name, g.subject, g.level, g.capacity, g.schedule, g.created_at AS "createdAt",
              f.name AS "filialName", t.full_name AS "teacherName", mu.full_name AS "managerName",
              (SELECT count(*)::int FROM group_members m WHERE m.group_id = g.id) AS "memberCount"
         FROM groups g
         LEFT JOIN filials f ON f.id = g.filial_id
         LEFT JOIN users t ON t.id = g.teacher_user_id
         LEFT JOIN users mu ON mu.id = g.manager_user_id
        WHERE NOT g.is_active AND g.ended_at IS NULL AND g.activated_at IS NULL AND g.filial_id = ANY($1::int[])
        ORDER BY g.created_at DESC LIMIT 200`, [scope.ids]);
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
        `SELECT id, capacity, is_active, filial_id, ended_at, activated_at FROM groups WHERE id = $1 FOR UPDATE`,
        [groupId],
      );
      if (!group) throw new NotFoundException('Guruh topilmadi.');
      // Kutilayotgan guruh (hali ochilmagan) ham öquvçi yig'adi; yopilgan yoki tugatilgan guruhga qöşilmaydi.
      const pending = !group.is_active && !group.ended_at && !group.activated_at;
      if (!group.is_active && !pending) {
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
      if (inserted[0] && count + 1 >= FILLED_COUNT) {
        // Bosh menejer KPI uçun: guruh 20 ga birinçi marta yetgan vaqt.
        await manager.query(`UPDATE groups SET filled_at = now() WHERE id = $1 AND filled_at IS NULL AND is_active AND activated_at >= $2::timestamptz`, [groupId, GROUP_KPI_SINCE]);
      }
      if (inserted[0]) {
        await this.applyDealPricing(manager, groupId, studentId);
        await this.notifyTeacher(manager, groupId, studentId);
      }
      await manager.query(
        `UPDATE student_intakes SET status = 'grouped' WHERE id = $1`,
        [studentId],
      );
    });
    // To'lov guruhga qo'shilishdan oldin qilingan bo'lsa, sotuvchi KPI'si shu yerda yoziladi (xato qo'shishni to'xtatmaydi).
    await settleLeadKpi(this.dataSource, studentId).catch(() => undefined);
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

  /** Ketish sabablari ro'yxati (faollari birinchi, tartib bo'yicha). */
  async departureReasons() {
    return this.dataSource.query(
      `SELECT key, label, sort, is_active AS "isActive" FROM departure_reasons ORDER BY is_active DESC, sort, label`,
    );
  }

  /** Yangi sabab: nomi takrorlansa mavjudi qaytadi (va kerak bo'lsa yana faollashadi). */
  async createDepartureReason(label: string, actorId: number) {
    const name = label.trim().replace(/\s+/g, ' ');
    if (name.length < 3) throw new BadRequestException('Sababni kamida 3 harf bilan yozing.');
    const [existing] = await this.dataSource.query(`SELECT key FROM departure_reasons WHERE lower(label) = lower($1)`, [name]);
    if (existing) {
      await this.dataSource.query(`UPDATE departure_reasons SET is_active = true WHERE key = $1`, [existing.key]);
      const [row] = await this.dataSource.query(`SELECT key, label, sort, is_active AS "isActive" FROM departure_reasons WHERE key = $1`, [existing.key]);
      return row;
    }
    const key = `c_${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;
    const [row] = await this.dataSource.query(
      `INSERT INTO departure_reasons (key, label, sort, created_by) VALUES ($1, $2, 500, $3)
       RETURNING key, label, sort, is_active AS "isActive"`,
      [key, name, actorId],
    );
    return row;
  }

  async updateDepartureReason(key: string, dto: { label?: string; isActive?: boolean }) {
    const name = dto.label?.trim().replace(/\s+/g, ' ');
    if (name) {
      const [clash] = await this.dataSource.query(`SELECT key FROM departure_reasons WHERE lower(label) = lower($1) AND key <> $2`, [name, key]);
      if (clash) throw new BadRequestException('Bunday sabab ro‘yxatda bor.');
    }
    const [row] = await this.dataSource.query(
      `UPDATE departure_reasons SET label = COALESCE($2, label), is_active = COALESCE($3, is_active) WHERE key = $1
       RETURNING key, label, sort, is_active AS "isActive"`,
      [key, name || null, dto.isActive ?? null],
    );
    if (!row) throw new NotFoundException('Sabab topilmadi.');
    return row;
  }

  async cancelPending(id: number, scope: FilialScope) {
    try {
      // TypeORM DELETE … RETURNING natijasini [qatorlar, soni] ko'rinishida qaytaradi.
      const result = await this.dataSource.query(
        `DELETE FROM groups g WHERE g.id = $1 AND g.filial_id = ANY($2::int[])
            AND NOT g.is_active AND g.ended_at IS NULL AND g.activated_at IS NULL
            AND NOT EXISTS (SELECT 1 FROM group_members m WHERE m.group_id = g.id)
          RETURNING g.id`, [id, scope.ids]);
      const rows: unknown[] = Array.isArray(result[0]) ? result[0] : result;
      if (!rows.length) throw new BadRequestException("Faqat bo'sh, hali ochilmagan guruhni bekor qilish mumkin. Avval o'quvchilarni boshqa guruhga o'tkazing.");
      // Bo'sh guruh bekor qilindi: uni yaratgani uchun yozilgan KPI qaytarib olinadi.
      await this.dataSource.query(`DELETE FROM kpi_entries WHERE rule_key = 'hm_group_waiting' AND ref_type = 'group' AND ref_id = $1`, [String(id)]);
      return { ok: true };
    } catch (error) {
      if ((error as { code?: string }).code === '23503') throw new BadRequestException('Bu guruhga bog‘liq yozuvlar bor, uni bekor qilib bo‘lmaydi.');
      throw error;
    }
  }

  async removeMember(groupId: number, studentId: string, dto: RemoveGroupMemberDto, actorId?: number) {
    const reasons = [...new Set((dto.reasons?.length ? dto.reasons : dto.reason ? [dto.reason] : []).map((key) => key.trim()).filter(Boolean))];
    if (reasons.length === 0) throw new BadRequestException('Ketish sababini tanlang.');
    const known: { key: string }[] = await this.dataSource.query(`SELECT key FROM departure_reasons WHERE key = ANY($1::varchar[])`, [reasons]);
    if (known.length !== reasons.length) throw new BadRequestException('Sabablardan biri topilmadi: ro‘yxatni yangilang.');
    await this.dataSource.transaction(async (manager) => {
      const deleted = await manager.query(
        `DELETE FROM group_members WHERE group_id = $1 AND student_id = $2
         RETURNING student_id`,
        [groupId, studentId],
      );
      if (!returnedRows(deleted)[0]) throw new NotFoundException('Öquvçi guruhda yöq.');
      await manager.query(
        `INSERT INTO group_departures (group_id, student_id, reason, reasons, note, removed_by)
         VALUES ($1, $2, $3, $4::varchar[], $5, $6)`,
        [groupId, studentId, reasons[0], reasons, (dto.note ?? '').trim().slice(0, 300), actorId ?? null],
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
      reason: string; reasons: string[]; reasonLabels: string[]; note: string; removedBy: string | null; at: string;
    }> = await this.dataSource.query(
      `SELECT d.id, d.student_id AS "studentId", i.full_name AS "fullName", d.group_id AS "groupId",
              g.name AS "groupName", d.reason, d.reasons, d.note, u.full_name AS "removedBy", d.created_at AS at,
              ARRAY(SELECT COALESCE(r.label, k) FROM unnest(CASE WHEN cardinality(d.reasons) > 0 THEN d.reasons ELSE ARRAY[d.reason] END) WITH ORDINALITY AS x(k, n)
                    LEFT JOIN departure_reasons r ON r.key = x.k ORDER BY x.n) AS "reasonLabels"
       FROM group_departures d
       JOIN student_intakes i ON i.id = d.student_id
       JOIN groups g ON g.id = d.group_id
       LEFT JOIN users u ON u.id = d.removed_by
       WHERE d.created_at >= now() - ($1::int * interval '1 day') AND g.filial_id = ANY($2::int[])
       ORDER BY d.created_at DESC
       LIMIT 500`,
      [days, scope.ids],
    );
    const labels = new Map<string, string>(
      (await this.departureReasons()).map((row: { key: string; label: string }) => [row.key, row.label]),
    );
    const counts = new Map<string, number>();
    for (const item of items) {
      for (const key of item.reasons?.length ? item.reasons : [item.reason]) counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    const byReason = [...counts.entries()]
      .map(([reason, count]) => ({ reason, label: labels.get(reason) ?? reason, count }))
      .sort((a, b) => b.count - a.count);
    return { days, total: items.length, byReason, items };
  }
}

