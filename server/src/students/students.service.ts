import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, MoreThanOrEqual, Repository } from 'typeorm';
import { CreateStudentIntakeDto } from './dto/create-student-intake.dto.js';
import { CreateStudentTestResultDto } from './dto/create-student-test-result.dto.js';
import { StudentIntake } from './entities/student-intake.entity.js';
import { ExamTablet } from './entities/exam-tablet.entity.js';
import { buildExamQuestions, scoreExamAnswers, SUBJECT_QUESTIONS } from './exam-questions.js';

const TABLET_COUNT = 5;
const TABLET_ONLINE_WINDOW_MS = 20_000;
const ACTIVE_STATUSES = ['assigned', 'in_progress'] as const;

@Injectable()
export class StudentsService {
  constructor(
    @InjectRepository(StudentIntake)
    private readonly studentIntakes: Repository<StudentIntake>,
    @InjectRepository(ExamTablet)
    private readonly examTablets: Repository<ExamTablet>,
  ) {}

  async create(dto: CreateStudentIntakeDto) {
    const intake = this.studentIntakes.create({
      fullName: dto.full_name.trim(),
      phone1: dto.phone1.trim(),
      phone2: dto.phone2.trim(),
      birthDate: dto.birth_date.trim(),
      district: dto.district.trim(),
      mahalla: dto.mahalla.trim(),
      street: dto.street.trim(),
      houseNo: dto.house_no.trim(),
      school: dto.school.trim(),
      grade: dto.grade.trim(),
      fatherName: dto.father_name.trim(),
      fatherJob: dto.father_job.trim(),
      fatherPhone: dto.father_phone.trim(),
      motherName: dto.mother_name.trim(),
      motherJob: dto.mother_job.trim(),
      motherPhone: dto.mother_phone.trim(),
      subjects: dto.subjects.map((subject) => subject.trim()).filter(Boolean),
      medium: dto.medium.trim(),
      goal: dto.goal.trim(),
      source: dto.source.trim(),
      consent: dto.consent,
      examStatus: 'waiting',
      tabletNumber: null,
      testSubject: null,
    });

    await this.studentIntakes.save(intake);
    return { id: intake.id, saved: true, examStatus: intake.examStatus };
  }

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
          (student) => student.tabletNumber === number && ACTIVE_STATUSES.includes(student.examStatus as (typeof ACTIVE_STATUSES)[number]),
        );
        return {
          number,
          online: Boolean(heartbeat && heartbeat.lastSeenAt.getTime() > onlineAfter),
          lastSeenAt: heartbeat?.lastSeenAt ?? null,
          activeStudent: activeStudent ? { id: activeStudent.id, fullName: activeStudent.fullName } : null,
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

  async getTabletTest(tabletNumber: number) {
    const intake = await this.studentIntakes.findOne({
      where: { tabletNumber, examStatus: In([...ACTIVE_STATUSES]) },
    });
    if (!intake) throw new NotFoundException('Planshetda faol test yo‘q.');
    if (!intake.testSubject) throw new ConflictException('Test fani belgilanmagan.');

    if (intake.examStatus === 'assigned') {
      intake.examStatus = 'in_progress';
      await this.studentIntakes.save(intake);
    }

    const questions = buildExamQuestions(intake.testSubject, intake.id);
    if (!questions.length) throw new BadRequestException('Bu fan uchun test savollari topilmadi.');

    return {
      studentId: intake.id,
      fullName: intake.fullName,
      grade: intake.grade,
      subject: intake.testSubject,
      questions: questions.map(({ id, prompt, choices }) => ({ id, prompt, choices })),
    };
  }

  async startExam(id: string, subject: string) {
    const intake = await this.studentIntakes.findOneBy({ id });
    if (!intake) throw new NotFoundException('O‘quvchi topilmadi.');
    if (intake.examStatus !== 'waiting') {
      throw new ConflictException('Bu o‘quvchi test navbatida emas. Sahifani yangilang.');
    }
    if (!intake.subjects.includes(subject)) {
      throw new BadRequestException('Tanlangan fan o‘quvchi anketasida yo‘q.');
    }
    if (!SUBJECT_QUESTIONS[subject]) {
      throw new BadRequestException('Bu fan uchun test savollari mavjud emas.');
    }

    const onlineAfter = new Date(Date.now() - TABLET_ONLINE_WINDOW_MS);
    const onlineTablets = (await this.examTablets.find({ order: { tabletNumber: 'ASC' } }))
      .filter((tablet) => tablet.lastSeenAt > onlineAfter);

    for (const tablet of onlineTablets) {
      try {
        const result = await this.studentIntakes
          .createQueryBuilder()
          .update(StudentIntake)
          .set({ examStatus: 'assigned', tabletNumber: tablet.tabletNumber, testSubject: subject })
          .where('id = :id AND exam_status = :waiting', { id, waiting: 'waiting' })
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

    const stillWaiting = await this.studentIntakes.findOneBy({ id, examStatus: 'waiting' });
    if (!stillWaiting) throw new ConflictException('O‘quvchi testi boshqa examiner tomonidan boshlangan.');
    throw new ConflictException('Hozir bo‘sh onlayn planshet yo‘q. Beshala planshetni tekshiring.');
  }

  async saveTestResult(id: string, dto: CreateStudentTestResultDto) {
    const subject = dto.subject.trim();
    const intake = await this.studentIntakes.findOneBy({ id });
    if (!intake) throw new NotFoundException('O‘quvchi topilmadi.');
    if (intake.examStatus !== 'in_progress' || intake.testSubject !== subject) {
      throw new ConflictException('Bu test hozir planshetda faol emas.');
    }

    const questions = buildExamQuestions(subject, intake.id);
    if (!questions.length) throw new BadRequestException('Bu fan uchun test savollari topilmadi.');
    if (dto.answers.length !== questions.length) {
      throw new BadRequestException('Barcha savollarga javob bering.');
    }
    if (dto.answers.some((answer) => answer < 0)) {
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
    await this.studentIntakes.save(intake);
    return {
      saved: true,
      score: result.score,
      total: result.total,
      reached_level: result.reachedLevel,
    };
  }
}
