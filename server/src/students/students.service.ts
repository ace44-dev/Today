import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, MoreThanOrEqual, Repository } from 'typeorm';
import { ExamService } from '../exam/exam.service.js';
import { scoreExamAnswers } from '../exam/exam-scoring.js';
import { CreateStudentIntakeDto } from './dto/create-student-intake.dto.js';
import { CreateStudentTestResultDto } from './dto/create-student-test-result.dto.js';
import { ExamTablet } from './entities/exam-tablet.entity.js';
import {
  StudentIntake,
  type StudentStatus,
} from './entities/student-intake.entity.js';

const TABLET_COUNT = 5;
const TABLET_ONLINE_WINDOW_MS = 20_000;
const ACTIVE_STATUSES = ['assigned', 'in_progress'] as const;

const GROUPS_SUBQUERY = `
  COALESCE((
    SELECT json_agg(json_build_object('id', g.id, 'name', g.name,
                                      'subject', g.subject, 'level', g.level))
    FROM group_members m JOIN groups g ON g.id = m.group_id
    WHERE m.student_id = s.id
  ), '[]'::json)`;

const SELECT = `
  SELECT s.id, s.full_name AS "fullName", s.phone1, s.phone2,
         s.birth_date AS "birthDate", s.district, s.mahalla, s.street,
         s.house_no AS "houseNo", s.school, s.grade,
         s.father_name AS "fatherName", s.father_phone AS "fatherPhone",
         s.mother_name AS "motherName", s.mother_phone AS "motherPhone",
         s.subjects, s.medium, s.goal, s.source, s.status,
         s.exam_status AS "examStatus", s.tablet_number AS "tabletNumber",
         s.test_subject AS "testSubject",
         s.test_results AS "testResults", s.created_at AS "createdAt",
         u.full_name AS "registeredByName",
         ${GROUPS_SUBQUERY} AS groups
  FROM student_intakes s
  LEFT JOIN users u ON u.id = s.registered_by`;

export const STUDENT_STATUSES: StudentStatus[] = [
  'waiting',
  'testing',
  'tested',
  'grouped',
];

@Injectable()
export class StudentsService {
  constructor(
    @InjectRepository(StudentIntake)
    private readonly studentIntakes: Repository<StudentIntake>,
    @InjectRepository(ExamTablet)
    private readonly examTablets: Repository<ExamTablet>,
    private readonly dataSource: DataSource,
    private readonly examService: ExamService,
  ) {}

  // ---- Ro'yxat, qidiruv, statistika ----

  async list(filters: { status?: string; q?: string }) {
    const params: unknown[] = [];
    const where: string[] = [];

    if (filters.status) {
      params.push(filters.status);
      where.push(`s.status = $${params.length}`);
    }
    if (filters.q?.trim()) {
      params.push(`%${filters.q.trim().toLowerCase()}%`);
      where.push(
        `(lower(s.full_name) LIKE $${params.length} OR s.phone1 LIKE $${params.length})`,
      );
    }

    return this.dataSource.query(
      `${SELECT}
       ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
       ORDER BY s.created_at DESC
       LIMIT 500`,
      params,
    );
  }

  async findOne(id: string) {
    const rows = await this.dataSource.query(`${SELECT} WHERE s.id = $1`, [id]);
    if (!rows[0]) throw new NotFoundException('O‘quvchi topilmadi.');
    return rows[0];
  }

  async stats() {
    const [row] = await this.dataSource.query(
      `SELECT COUNT(*)::int AS total,
              COUNT(*) FILTER (WHERE status = 'waiting')::int AS waiting,
              COUNT(*) FILTER (WHERE status = 'testing')::int AS testing,
              COUNT(*) FILTER (WHERE status = 'tested')::int AS tested,
              COUNT(*) FILTER (WHERE status = 'grouped')::int AS grouped
       FROM student_intakes`,
    );
    return row;
  }

  // ---- Ro'yxatdan o'tkazish (menejer) ----

  async create(dto: CreateStudentIntakeDto, registeredBy: number) {
    const intake = this.studentIntakes.create({
      fullName: dto.full_name.trim(),
      phone1: dto.phone1.trim(),
      phone2: dto.phone2?.trim() ?? '',
      birthDate: dto.birth_date?.trim() ?? '',
      district: dto.district?.trim() ?? '',
      mahalla: dto.mahalla?.trim() ?? '',
      street: dto.street?.trim() ?? '',
      houseNo: dto.house_no?.trim() ?? '',
      school: dto.school?.trim() ?? '',
      grade: dto.grade?.trim() ?? '',
      fatherName: dto.father_name?.trim() ?? '',
      fatherJob: dto.father_job?.trim() ?? '',
      fatherPhone: dto.father_phone?.trim() ?? '',
      motherName: dto.mother_name?.trim() ?? '',
      motherJob: dto.mother_job?.trim() ?? '',
      motherPhone: dto.mother_phone?.trim() ?? '',
      subjects: dto.subjects.map((subject) => subject.trim()).filter(Boolean),
      medium: dto.medium?.trim() ?? '',
      goal: dto.goal?.trim() ?? '',
      source: dto.source?.trim() ?? '',
      consent: dto.consent,
      status: 'waiting',
      registeredBy,
      examStatus: 'waiting',
      tabletNumber: null,
      testSubject: null,
      testQuestions: null,
    });

    await this.studentIntakes.save(intake);
    return {
      id: intake.id,
      saved: true,
      status: intake.status,
      examStatus: intake.examStatus,
    };
  }

  // ---- Imtihon: examiner navbati va planshetlar ----

  async getExaminerDashboard() {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const [students, tabletCheckIns] = await Promise.all([
      this.studentIntakes.find({
        where: [
          { createdAt: MoreThanOrEqual(startOfToday) },
          { examStatus: In([...ACTIVE_STATUSES]) },
        ],
        order: { createdAt: 'ASC' },
      }),
      this.examTablets.find(),
    ]);
    const onlineAfter = Date.now() - TABLET_ONLINE_WINDOW_MS;

    return {
      students: students.map((student) => ({
        id: student.id,
        fullName: student.fullName,
        phone: student.phone1,
        grade: student.grade,
        subjects: student.subjects,
        status: student.status,
        examStatus: student.examStatus,
        tabletNumber: student.tabletNumber,
        testSubject: student.testSubject,
        testResults: student.testResults,
        createdAt: student.createdAt,
      })),
      tablets: Array.from({ length: TABLET_COUNT }, (_, index) => {
        const number = index + 1;
        const heartbeat = tabletCheckIns.find((tablet) => tablet.tabletNumber === number);
        const activeStudent = students.find(
          (student) =>
            student.tabletNumber === number &&
            ACTIVE_STATUSES.includes(student.examStatus as (typeof ACTIVE_STATUSES)[number]),
        );
        return {
          number,
          online: Boolean(heartbeat && heartbeat.lastSeenAt.getTime() > onlineAfter),
          lastSeenAt: heartbeat?.lastSeenAt ?? null,
          activeStudent: activeStudent
            ? { id: activeStudent.id, fullName: activeStudent.fullName }
            : null,
        };
      }),
    };
  }

  async getTabletCurrent(tabletNumber: number) {
    await this.examTablets.upsert(
      { tabletNumber, lastSeenAt: new Date() },
      ['tabletNumber'],
    );

    let intake = await this.studentIntakes.findOne({
      where: { tabletNumber, examStatus: In([...ACTIVE_STATUSES]) },
    });
    if (intake?.examStatus === 'assigned') {
      intake.examStatus = 'in_progress';
      intake = await this.studentIntakes.save(intake);
    }

    return {
      tabletNumber,
      assignment: intake
        ? {
            id: intake.id,
            fullName: intake.fullName,
            grade: intake.grade,
            subject: intake.testSubject,
          }
        : null,
    };
  }

  /** Planshetga savollarni beradi — to'g'ri javoblarsiz. */
  async getTabletTest(tabletNumber: number) {
    const intake = await this.studentIntakes.findOne({
      where: { tabletNumber, examStatus: In([...ACTIVE_STATUSES]) },
    });
    if (!intake) throw new NotFoundException('Planshetda faol test yo‘q.');
    if (!intake.testSubject) throw new ConflictException('Test fani belgilanmagan.');

    if (!intake.testQuestions?.length) {
      intake.testQuestions = await this.examService.buildSnapshot(intake.testSubject);
    }
    if (intake.examStatus === 'assigned') intake.examStatus = 'in_progress';
    await this.studentIntakes.save(intake);

    return {
      studentId: intake.id,
      fullName: intake.fullName,
      grade: intake.grade,
      subject: intake.testSubject,
      questions: intake.testQuestions.map(({ id, prompt, choices }) => ({ id, prompt, choices })),
    };
  }

  /**
   * Examiner navbatdagi o'quvchini birinchi bo'sh onlayn planshetga biriktiradi.
   * Qayta test (boshqa fan) uchun yakunlangan o'quvchi ham qabul qilinadi.
   */
  async startExam(id: string, subject: string) {
    const intake = await this.studentIntakes.findOneBy({ id });
    if (!intake) throw new NotFoundException('O‘quvchi topilmadi.');
    if (intake.examStatus !== 'waiting' && intake.examStatus !== 'completed') {
      throw new ConflictException('Bu o‘quvchi test navbatida emas. Sahifani yangilang.');
    }
    if (!intake.subjects.includes(subject)) {
      throw new BadRequestException('Tanlangan fan o‘quvchi anketasida yo‘q.');
    }
    if (!(await this.examService.isSubjectReady(subject))) {
      throw new BadRequestException(
        'Bu fan uchun test savollari yetarli emas (har darajada kamida 10 ta faol savol kerak).',
      );
    }

    const onlineAfter = new Date(Date.now() - TABLET_ONLINE_WINDOW_MS);
    const onlineTablets = (await this.examTablets.find({ order: { tabletNumber: 'ASC' } }))
      .filter((tablet) => tablet.lastSeenAt > onlineAfter);

    for (const tablet of onlineTablets) {
      try {
        const result = await this.studentIntakes
          .createQueryBuilder()
          .update(StudentIntake)
          .set({
            examStatus: 'assigned',
            tabletNumber: tablet.tabletNumber,
            testSubject: subject,
            testQuestions: null,
            status: () => "CASE WHEN status = 'grouped' THEN 'grouped' ELSE 'testing' END",
          })
          .where("id = :id AND exam_status IN ('waiting', 'completed')", { id })
          .andWhere(
            `NOT EXISTS (
              SELECT 1 FROM student_intakes active
              WHERE active.tablet_number = :tabletNumber
                AND active.exam_status IN ('assigned', 'in_progress')
            )`,
            { tabletNumber: tablet.tabletNumber },
          )
          .execute();
        if (result.affected) {
          return { id, tabletNumber: tablet.tabletNumber, subject, examStatus: 'assigned' as const };
        }
      } catch (error) {
        const databaseCode = (error as { driverError?: { code?: string } }).driverError?.code;
        if (databaseCode !== '23505') throw error;
      }
    }

    const stillQueued = await this.studentIntakes.findOne({
      where: { id, examStatus: In(['waiting', 'completed']) },
    });
    if (!stillQueued) throw new ConflictException('O‘quvchi testi boshqa examiner tomonidan boshlangan.');
    throw new ConflictException('Hozir bo‘sh onlayn planshet yo‘q. Planshetni tekshiring.');
  }

  /**
   * Planshetdan kelgan javoblarni SERVER tekshiradi (to'g'ri javoblar
   * o'quvchi yozuvidagi snapshot'da). Natija va daraja saqlanadi.
   */
  async saveTestResult(id: string, dto: CreateStudentTestResultDto) {
    const subject = dto.subject.trim();

    return this.dataSource.transaction(async (manager) => {
      const intake = await manager.findOne(StudentIntake, {
        where: { id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!intake) throw new NotFoundException('O‘quvchi topilmadi.');
      if (intake.examStatus !== 'in_progress' || intake.testSubject !== subject) {
        throw new ConflictException('Bu test hozir planshetda faol emas.');
      }

      const questions = intake.testQuestions ?? [];
      if (!questions.length) throw new BadRequestException('Bu test uchun savollar topilmadi.');
      if (dto.answers.length !== questions.length || dto.answers.some((answer) => answer < 0)) {
        throw new BadRequestException('Barcha savollarga javob bering.');
      }

      const result = scoreExamAnswers(questions, dto.answers);

      intake.testResults = [
        ...(intake.testResults ?? []).filter((item) => item.subject !== subject),
        {
          subject,
          score: result.score,
          total: result.total,
          reached_level: result.reachedLevel,
          completed_at: new Date().toISOString(),
        },
      ];
      intake.examStatus = 'completed';
      intake.tabletNumber = null;

      if (intake.status !== 'grouped') {
        const tested = new Set(intake.testResults.map((item) => item.subject));
        intake.status = intake.subjects.every((name) => tested.has(name)) ? 'tested' : 'testing';
      }

      await manager.save(intake);
      return {
        saved: true,
        score: result.score,
        total: result.total,
        reached_level: result.reachedLevel,
        status: intake.status,
      };
    });
  }

  // ---- Guruhga biriktirish uchun takliflar ----

  /** Natija darajasiga mos, joyi bor guruhlar. */
  async groupSuggestions(id: string) {
    const student = await this.findOne(id);
    const results = (student.testResults ?? []) as {
      subject: string;
      reached_level: number;
    }[];

    const suggestions = [];
    for (const result of results) {
      const groups = await this.dataSource.query(
        `SELECT g.id, g.name, g.subject, g.level, g.capacity,
                (SELECT COUNT(*)::int FROM group_members m WHERE m.group_id = g.id) AS "memberCount"
         FROM groups g
         WHERE g.is_active = true AND g.subject = $1 AND g.level = $2
           AND NOT EXISTS (SELECT 1 FROM group_members m
                           WHERE m.group_id = g.id AND m.student_id = $3)
         ORDER BY g.name`,
        [result.subject, result.reached_level, id],
      );
      suggestions.push({
        subject: result.subject,
        level: result.reached_level,
        groups: groups.filter(
          (g: { memberCount: number; capacity: number }) =>
            g.memberCount < g.capacity,
        ),
      });
    }
    return suggestions;
  }
}
