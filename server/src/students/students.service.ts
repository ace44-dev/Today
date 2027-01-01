import { groupOwnerSql, type GroupOwner } from '../groups/group-owner.js';
import { rankGroups, type GroupCandidate } from './group-fit.js';
import { MEMBER_EXPECTED, MEMBER_FEE } from '../finance/owed.js';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, DataSource, Repository } from 'typeorm';
import { writeFilial } from '../filials/current-filial.js';
import type { FilialScope } from '../filials/filial-scope.js';
import { likeTerm, queryPaged, WhereBuilder, type PageParams } from '../common/pagination.js';
import { ExamService } from '../exam/exam.service.js';
import { analyzeExamAnswers, cefrToGroupLevel, findStopLevel, levelSizes, scoreExamAnswers } from '../exam/exam-scoring.js';

/** Imtihonchi tanlamasa, har darajada shuncha to'g'ri javob kerak. */
/** Bosqichda 15 savoldan kamida shuncha to'g'ri bo'lmasa test to'xtatiladi (avval 10 dan 4 edi — bir xil ulush). */
export const DEFAULT_MIN_CORRECT = 6;

type TimedIntake = { testTimeLimitMin: number | null; testStartedAt: Date | null };

function remainingSeconds(intake: TimedIntake): number | null {
  if (!intake.testTimeLimitMin || !intake.testStartedAt) return null;
  const end = new Date(intake.testStartedAt).getTime() + intake.testTimeLimitMin * 60_000;
  return Math.max(0, Math.round((end - Date.now()) / 1000));
}

function timeExpired(intake: TimedIntake): boolean {
  if (!intake.testTimeLimitMin || !intake.testStartedAt) return false;
  const end = new Date(intake.testStartedAt).getTime() + intake.testTimeLimitMin * 60_000;
  // Brauzer taymeri bir-ikki soniya oldin tugashi mumkin — shuncha farq kechiriladi.
  return Date.now() >= end - 2_000;
}
import { CEFR_SUBJECTS, CreateStudentIntakeDto } from './dto/create-student-intake.dto.js';
import { awardKpi } from '../kpi/kpi-rules.js';
import { linkLeadToIntake, matchLeadForIntake } from '../sales/sales.service.js';
import { returnedRows } from '../common/returned-rows.js';
import { intakeCompleteness, missingRequired } from './completeness.js';
import { validateDeal } from './deal-logic.js';
import { validatePricing, type DealPricing } from './deal-pricing.js';
import { buildJourney } from './journey.js';
import { examKindOf, examSubjectsOf, type CourseDef } from './courses.js';
import { CourseCatalogService } from '../course-catalog/course-catalog.service.js';
import { issueStudentCredentials, type StudentCredentials } from './student-credentials.js';
import { decryptPassword } from './password-vault.js';
import type { CefrResultDto, SurveyDto } from './dto/tablet-result.dto.js';
import { CreateStudentTestResultDto } from './dto/create-student-test-result.dto.js';
import {
  StudentIntake,
  type StudentStatus,
} from './entities/student-intake.entity.js';


const GROUPS_SUBQUERY = `
  COALESCE((
    SELECT json_agg(json_build_object('id', g.id, 'name', g.name,
                                      'subject', g.subject, 'level', g.level))
    FROM group_members m JOIN groups g ON g.id = m.group_id
    WHERE m.student_id = s.id
  ), '[]'::json)`;

const SELECT = `
  SELECT s.id, s.filial_id AS "filialId", s.full_name AS "fullName", s.phone1, s.phone2,
         s.birth_date AS "birthDate", s.district, s.mahalla, s.street,
         s.house_no AS "houseNo", s.school, s.grade,
         s.faculty, s.courses, s.extra_phones AS "extraPhones", s.tags, s.import_note AS "importNote",
         s.father_name AS "fatherName", s.father_job AS "fatherJob", s.father_phone AS "fatherPhone",
         s.mother_name AS "motherName", s.mother_job AS "motherJob", s.mother_phone AS "motherPhone",
         s.subjects, s.medium, s.goal, s.source, s.status,
         s.exam_status AS "examStatus",
         s.test_subject AS "testSubject",
         s.test_results AS "testResults", s.created_at AS "createdAt",
         s.claimed_cefr AS "claimedCefr", s.preferred_times AS "preferredTimes",
         s.cefr_outcome AS "cefrOutcome", (s.psych_finished_at IS NOT NULL) AS "psychSubmitted",
         COALESCE((SELECT count(*) FROM jsonb_array_elements(s.psych_snapshot) a WHERE a->>'flag' = 'true'), 0)::int AS "psychFlags",
         u.full_name AS "registeredByName",
         s.deal_status AS "dealStatus", s.deal_note AS "dealNote", s.deal_at AS "dealAt", du.full_name AS "dealByName",
         s.data_wrong_at AS "dataWrongAt", s.data_wrong_note AS "dataWrongNote", s.data_wrong_kpi AS "dataWrongKpi",
         s.deal_price::float8 AS "dealPrice", s.deal_discount_type AS "dealDiscountType", s.deal_discount_value::float8 AS "dealDiscountValue",
         s.deal_monthly::float8 AS "dealMonthly", s.deal_start_date::text AS "dealStartDate", s.deal_first_month::float8 AS "dealFirstMonth",
         ${GROUPS_SUBQUERY} AS groups
  FROM student_intakes s
  LEFT JOIN users u ON u.id = s.registered_by
  LEFT JOIN users du ON du.id = s.deal_by`;

/** Boshqa filialdan ko'chirib kelingan, hali yangi filialda guruhi yo'q o'quvchi: u markazning o'quvchisi, "O'quvchilar"da turadi. */
export const TRANSFERRED_IN = `(s.status <> 'grouped' AND EXISTS (SELECT 1 FROM student_transfers tr WHERE tr.student_id = s.id AND tr.status = 'approved' AND tr.to_filial_id = s.filial_id))`;

/** Ro'yxatdan o'tganiga 24 soatdan oshgan, lekin hali imtihon topshirmagan (yoki tugatmagan) o'quvchi. */
export const OVERDUE_UNTESTED = `s.status IN ('waiting', 'testing') AND s.created_at < now() - interval '24 hours' AND NOT ${TRANSFERRED_IN}`;

export const STUDENT_STATUSES: StudentStatus[] = [
  'waiting',
  'testing',
  'tested',
  'grouped',
];

const CEFR_SUBJECT_NAMES = ['Ingliz tili', 'IELTS'];

@Injectable()
export class StudentsService {
  private readonly logger = new Logger(StudentsService.name);

  constructor(
    @InjectRepository(StudentIntake)
    private readonly studentIntakes: Repository<StudentIntake>,
    private readonly dataSource: DataSource,
    private readonly examService: ExamService,
    private readonly courseCatalog: CourseCatalogService,
  ) {}

  /** Har bir o'quvchi qatoriga anketa to'liqligi (rang uchun) qo'shiladi. */
  private withCompleteness<T extends Parameters<typeof intakeCompleteness>[0]>(row: T) {
    return { ...row, completeness: intakeCompleteness(row) };
  }

  // ---- Ro'yxat, qidiruv, statistika ----

  async list(
    filters: {
      status?: string;
      /** `admission` — qabul jarayoni; `enrolled` — guruhga qo'yilgan; `untested` — 24 soatdan beri imtihon olinmagan. */
      view?: string;
      q?: string;
      grade?: string;
      subject?: string;
      psych?: string;
      paging?: PageParams | null;
    },
    scope: FilialScope,
    owner?: GroupOwner,
  ) {
    const term = likeTerm(filters.q);
    const where = new WhereBuilder()
      .add((p) => `s.filial_id = ANY(${p}::int[])`, scope.ids)
      .add((p) => `s.status = ${p}`, filters.status)
      .add((p) => `s.grade = ${p}`, filters.grade)
      .add((p) => `${p} = ANY(s.subjects)`, filters.subject)
      .add(
        (p) =>
          `(tt_fold(s.full_name) LIKE ${p} OR s.phone1 LIKE ${p} OR s.phone2 LIKE ${p}
            OR s.father_phone LIKE ${p} OR s.mother_phone LIKE ${p}
            OR s.extra_phones::text LIKE ${p})`,
        term,
      );
    // Menejer/moliyachi guruhga qo'yilgan o'quvchilardan faqat o'z guruhlarinikini ko'radi; guruhsiz (qabul bosqichidagi) o'quvchilar hammaga ochiq.
    const ownerSql = groupOwnerSql('og', owner);
    if (ownerSql !== 'TRUE') {
      where.raw(`(NOT EXISTS (SELECT 1 FROM group_members om WHERE om.student_id = s.id)
        OR EXISTS (SELECT 1 FROM group_members om JOIN groups og ON og.id = om.group_id WHERE om.student_id = s.id AND ${ownerSql}))`);
    }
    if (filters.view === 'enrolled') where.raw(`(s.status = 'grouped' OR ${TRANSFERRED_IN})`);
    else if (filters.view === 'untested') where.raw(OVERDUE_UNTESTED);
    else if (filters.view === 'admission') where.raw(`s.status <> 'grouped' AND NOT ${TRANSFERRED_IN} AND NOT (${OVERDUE_UNTESTED})`);
    if (filters.psych === 'flagged') where.raw(`EXISTS (SELECT 1 FROM jsonb_array_elements(s.psych_snapshot) a WHERE a->>'flag' = 'true')`);
    else if (filters.psych === 'done') where.raw('s.psych_finished_at IS NOT NULL');
    else if (filters.psych === 'missing') where.raw('s.psych_finished_at IS NULL');
    const result = await queryPaged<Parameters<typeof intakeCompleteness>[0]>(this.dataSource, {
      select: SELECT,
      countFrom: 'SELECT COUNT(*)::int AS n FROM student_intakes s',
      where,
      orderBy: 's.created_at DESC, s.id',
      paging: filters.paging ?? null,
      legacyLimit: 500,
    });
    return Array.isArray(result)
      ? result.map((row) => this.withCompleteness(row))
      : { ...result, items: result.items.map((row) => this.withCompleteness(row)) };
  }

  async findOne(id: string) {
    const rows = await this.dataSource.query(`${SELECT} WHERE s.id = $1`, [id]);
    if (!rows[0]) throw new NotFoundException('Öquvçi topilmadi.');
    return this.withCompleteness(rows[0]);
  }

  /**
   * O'quvchi kartasi: qabul ma'lumoti, imtihon natijalari, guruhlar va dars jadvali,
   * jurnal (baho + davomat) hamda to'lovlar — bitta so'rovda.
   */
  async profile(id: string, scope?: FilialScope, owner?: GroupOwner) {
    const student = await this.findOne(id);
    // Guruhga qo'yilgan o'quvchi faqat o'z guruhi menejeri/moliyachisiga ochiq; guruhsiz o'quvchi hammaga.
    const ownerSql = groupOwnerSql('og', owner);
    if (ownerSql !== 'TRUE') {
      const [visible] = await this.dataSource.query(
        `SELECT (NOT EXISTS (SELECT 1 FROM group_members om WHERE om.student_id = $1)
            OR EXISTS (SELECT 1 FROM group_members om JOIN groups og ON og.id = om.group_id WHERE om.student_id = $1 AND ${ownerSql})) AS ok`,
        [id],
      );
      if (!visible?.ok) throw new NotFoundException('Öquvçi topilmadi.');
    }
    const [moved] = await this.dataSource.query(
      `SELECT EXISTS (SELECT 1 FROM student_intakes s WHERE s.id = $1 AND ${TRANSFERRED_IN}) AS "transferredIn"`,
      [id],
    );

    const groups = await this.dataSource.query(
      `SELECT g.id, g.name, g.subject, g.level, g.monthly_fee::float8 AS "monthlyFee",
              g.schedule, g.is_active AS "isActive", m.joined_at AS "joinedAt", m.program,
              m.teacher_share_pct::float8 AS "teacherSharePct", t.full_name AS "teacherName", r.name AS "roomName"
       FROM group_members m
       JOIN groups g ON g.id = m.group_id
       LEFT JOIN users t ON t.id = g.teacher_user_id
       LEFT JOIN rooms r ON r.id = g.room_id
       WHERE m.student_id = $1
       ORDER BY g.is_active DESC, m.joined_at DESC`,
      [id],
    );

    const lessons = await this.dataSource.query(
      `SELECT l.lesson_date::text AS date, l.topic, l.homework, g.name AS "groupName",
              e.attendance, e.lesson_grade AS "lessonGrade", e.homework_grade AS "homeworkGrade",
              e.conduct_grade AS "conductGrade", e.note
       FROM school_students ss
       JOIN lesson_journal_entries e ON e.student_id = ss.id
       JOIN lesson_plans l ON l.id = e.lesson_id
       JOIN school_groups g ON g.id = l.group_id
       WHERE ss.intake_id = $1
       ORDER BY l.lesson_date DESC, e.id DESC
       LIMIT 300`,
      [id],
    );
    const count = (attendance: string) => lessons.filter((row: { attendance: string }) => row.attendance === attendance).length;
    const average = (key: 'lessonGrade' | 'homeworkGrade' | 'conductGrade') => {
      const values = lessons.map((row: Record<string, number | null>) => row[key]).filter((value: number | null): value is number => value !== null);
      return values.length ? Math.round((values.reduce((sum: number, value: number) => sum + value, 0) / values.length) * 10) / 10 : null;
    };
    const attendance = {
      lessons: lessons.length,
      present: count('present'),
      late: count('late'),
      absent: count('absent'),
      rate: lessons.length ? Math.round(((count('present') + count('late')) / lessons.length) * 100) : null,
      averages: { lesson: average('lessonGrade'), homework: average('homeworkGrade'), conduct: average('conductGrade') },
    };

    const payments = await this.dataSource.query(
      `SELECT p.id, p.amount::float8 AS amount, p.method, p.paid_at::text AS "paidAt", p.note,
              g.name AS "groupName"
       FROM payments p LEFT JOIN groups g ON g.id = p.group_id
       WHERE p.student_id = $1
         AND ($2::int[] IS NULL OR p.filial_id = ANY($2::int[]))
       ORDER BY p.paid_at DESC, p.id DESC`,
      // Filiallararo ko'chirilgan o'quvchining to'lovlari eski filialda qoladi: yangi filial xodimi ularni ko'rmasligi kerak.
      [id, scope ? scope.ids : null],
    );
    const [owed] = await this.dataSource.query(
      `SELECT COALESCE(SUM(${MEMBER_EXPECTED}), 0)::float8 AS expected,
              COALESCE(SUM(${MEMBER_FEE}), 0)::float8 AS monthly
       FROM group_members m JOIN groups g ON g.id = m.group_id
       WHERE m.student_id = $1 AND g.is_active AND ${MEMBER_FEE} > 0`,
      [id],
    );
    const paid = payments.reduce((sum: number, row: { amount: number }) => sum + row.amount, 0);
    const finance = { expected: owed.expected, monthly: owed.monthly, paid, debt: Math.max(owed.expected - paid, 0) };

    const [psych] = await this.dataSource.query(
      `SELECT psych_snapshot AS answers, psych_finished_at AS "finishedAt" FROM student_intakes WHERE id = $1`,
      [id],
    );
    const psychReport = psych?.answers ? { finishedAt: psych.finishedAt, answers: psych.answers } : null;

    return { student: { ...student, transferredIn: moved?.transferredIn === true }, groups, attendance, lessons, payments, finance, psychReport };
  }

  /** Shu telefon (oxirgi 9 raqam) bilan oldin ro'yxatga olingan o'quvchilar. */
  async findByPhone(phone: string, scope: FilialScope) {
    const digits = phone.replace(/\D/g, '').slice(-9);
    if (digits.length !== 9) return { matches: [] };
    const matches = await this.dataSource.query(
      `SELECT id, full_name AS "fullName", created_at AS "createdAt"
       FROM student_intakes
       WHERE filial_id = ANY($2::int[])
         AND (right(regexp_replace(phone1, '\\D', '', 'g'), 9) = $1
          OR right(regexp_replace(phone2, '\\D', '', 'g'), 9) = $1
          OR EXISTS (SELECT 1 FROM jsonb_array_elements_text(COALESCE(extra_phones->'student', '[]'::jsonb)) p
                     WHERE right(regexp_replace(p, '\\D', '', 'g'), 9) = $1))
       ORDER BY created_at DESC LIMIT 3`,
      [digits, scope.ids],
    );
    return { matches };
  }

  /** Chala anketani to'ldirish/tahrirlash. KPI faqat yaratilganda to'liq anketa uchun yoziladi, bu yerda yozilmaydi. */
  async updateIntake(id: string, dto: CreateStudentIntakeDto) {
    const intake = await this.studentIntakes.findOne({ where: { id } });
    if (!intake) throw new NotFoundException('Öquvçi topilmadi.');
    if (intakeCompleteness(intake).level === 'complete') {
      throw new BadRequestException('Töliq anketa özgartirilmaydi.');
    }
    const catalog = await this.courseCatalog.defs();
    await this.courseCatalog.assertKnown(dto.courses ?? []);
    const fields = this.intakeFields(dto, catalog);
    this.assertRequired(fields);
    Object.assign(intake, fields);
    await this.studentIntakes.save(intake);
    return { id: intake.id, saved: true, completeness: intakeCompleteness(intake) };
  }

  /** Tahrirlash oynasi uchun: saqlangan anketa forma shaklida. */
  async intakeForm(id: string) {
    const row = await this.studentIntakes.findOne({ where: { id } });
    if (!row) throw new NotFoundException('Öquvçi topilmadi.');
    return {
      completeness: intakeCompleteness(row),
      form: {
        full_name: row.fullName, phone1: row.phone1, extra_phones: row.extraPhones?.student ?? [],
        birth_date: row.birthDate, district: row.district, mahalla: row.mahalla, street: row.street, house_no: row.houseNo,
        school: row.school, faculty: row.faculty, grade: row.grade,
        father_name: row.fatherName, father_job: row.fatherJob, father_phone: row.fatherPhone, father_extra_phones: row.extraPhones?.father ?? [],
        mother_name: row.motherName, mother_job: row.motherJob, mother_phone: row.motherPhone, mother_extra_phones: row.extraPhones?.mother ?? [],
        courses: row.courses ?? [], medium: row.medium, source: row.source,
        preferred_times: row.preferredTimes ?? [],
        has_phone: row.hasPhone, brings_phone: row.bringsPhone,
      },
    };
  }

  async stats(scope: FilialScope) {
    const [row] = await this.dataSource.query(
      `SELECT COUNT(*)::int AS total,
              COUNT(*) FILTER (WHERE s.status = 'waiting' AND NOT ${TRANSFERRED_IN} AND NOT (${OVERDUE_UNTESTED}))::int AS waiting,
              COUNT(*) FILTER (WHERE s.status = 'testing' AND NOT ${TRANSFERRED_IN} AND NOT (${OVERDUE_UNTESTED}))::int AS testing,
              COUNT(*) FILTER (WHERE s.status = 'tested' AND NOT ${TRANSFERRED_IN})::int AS tested,
              COUNT(*) FILTER (WHERE s.status = 'grouped' OR ${TRANSFERRED_IN})::int AS grouped,
              COUNT(*) FILTER (WHERE ${OVERDUE_UNTESTED})::int AS untested
       FROM student_intakes s WHERE s.filial_id = ANY($1::int[])`,
      [scope.ids],
    );
    return row;
  }

  // ---- Ro'yxatdan o'tkazish (menejer) ----

  /** Majburiy bo'limlar (asosiy ma'lumotlar, o'qish va kurslar) to'ldirilmasa, saqlanmaydi. */
  private assertRequired(fields: ReturnType<StudentsService['intakeFields']>) {
    const missing = missingRequired(fields);
    if (missing.length > 0) throw new BadRequestException(`Majburiy maydonlar töldirilmagan: ${missing.join(', ')}.`);
  }

  /** Anketa maydonlari (yaratish va tahrirlashda bir xil). */
  private intakeFields(dto: CreateStudentIntakeDto, catalog: CourseDef[]) {
    const text = (value?: string) => value?.trim() ?? '';
    const phones = (list?: string[]) => [...new Set((list ?? []).map((phone) => phone.trim()).filter(Boolean))];
    const extra = {
      student: phones(dto.extra_phones),
      father: phones(dto.father_extra_phones),
      mother: phones(dto.mother_extra_phones),
    };
    const courses = [...new Set(dto.courses ?? [])];
    // Imtihon fanlari kurslardan hisoblanadi (savol banki fan nomi bo'yicha ishlaydi).
    const subjects = examSubjectsOf(courses, catalog);
    return {
      fullName: dto.full_name.trim(),
      phone1: text(dto.phone1),
      phone2: extra.student[0] ?? '',
      extraPhones: extra,
      birthDate: text(dto.birth_date),
      district: text(dto.district),
      mahalla: text(dto.mahalla),
      street: text(dto.street),
      houseNo: text(dto.house_no),
      school: text(dto.school),
      faculty: text(dto.faculty),
      grade: text(dto.grade),
      fatherName: text(dto.father_name),
      fatherJob: text(dto.father_job),
      fatherPhone: text(dto.father_phone),
      motherName: text(dto.mother_name),
      motherJob: text(dto.mother_job),
      motherPhone: text(dto.mother_phone),
      courses,
      subjects,
      medium: text(dto.medium),
      goal: '',
      source: text(dto.source),
      consent: false,
      claimedCefr:
        dto.claimed_cefr && subjects.some((subject) => CEFR_SUBJECTS.includes(subject))
          ? dto.claimed_cefr
          : null,
      preferredTimes: dto.preferred_times ?? [],
      hasPhone: dto.has_phone ?? null,
      bringsPhone: dto.has_phone === false ? false : dto.brings_phone ?? null,
    };
  }

  /** Excel importi: tekshirilgan qatorlar bir tranzaksiyada saqlanadi (to'liqlik majburiy emas, KPI berilmaydi). */
  async importMany(rows: CreateStudentIntakeDto[], registeredBy: number, scope: FilialScope) {
    const catalog = await this.courseCatalog.defs();
    const filialId = writeFilial(scope);
    const entities = rows.map((dto) => this.studentIntakes.create({
      ...this.intakeFields(dto, catalog),
      status: 'waiting',
      registeredBy,
      filialId,
      examStatus: 'waiting',
      testSubject: null,
      testQuestions: null,
    }));
    await this.dataSource.transaction(async (manager) => {
      for (let start = 0; start < entities.length; start += 100) await manager.save(entities.slice(start, start + 100));
    });
    return entities.length;
  }

  async create(dto: CreateStudentIntakeDto, registeredBy: number, scope: FilialScope) {
    const catalog = await this.courseCatalog.defs();
    await this.courseCatalog.assertKnown(dto.courses ?? []);
    const fields = this.intakeFields(dto, catalog);
    this.assertRequired(fields);
    const intake = this.studentIntakes.create({
      ...fields,
      status: 'waiting',
      registeredBy,
      filialId: writeFilial(scope),
      examStatus: 'waiting',
      testSubject: null,
      testQuestions: null,
    });

    await this.studentIntakes.save(intake);
    const completeness = intakeCompleteness(intake);
    if (completeness.level === 'complete') {
      await awardKpi(this.dataSource, { userId: registeredBy, ruleKey: 'intake_complete', refType: 'intake', refId: intake.id, label: `Anketa: ${intake.fullName}` });
    }
    // Sotuv bo'limi olib kelgan lead bo'lsa — tug'ilgan sana (+ ism yoki telefon) bo'yicha bog'lanadi, sotuvchiga KPI yoziladi.
    const linked = dto.lead_id
      ? await linkLeadToIntake(this.dataSource, dto.lead_id, intake, registeredBy).catch(() => false)
      : false;
    if (!linked) {
      await matchLeadForIntake(this.dataSource, intake, registeredBy).catch((error: unknown) => {
        this.logger.warn(`Lead moslashda xato: ${error instanceof Error ? error.message : String(error)}`);
      });
    }
    return {
      id: intake.id,
      saved: true,
      status: intake.status,
      examStatus: intake.examStatus,
      completeness,
    };
  }

  // ---- Imtihon: navbat va testni ochish ----

  /** Bugun ro'yxatdan o'tganlar va testi davom etayotganlar (examiner va menejer ko'radi). */
  async getExamQueue(scope: FilialScope) {
    const catalog = await this.courseCatalog.defs();
    // "Bugun" — Toshkent vaqti bilan (server UTC da ishlasa ham tun yarmi bo'yicha to'g'ri).
    const DAY_START = `(date_trunc('day', now() AT TIME ZONE 'Asia/Tashkent') AT TIME ZONE 'Asia/Tashkent')`;
    // Kutayotganlar, davom etayotganlar va hali boshqa fanlari qolganlar kunidan qat'i nazar ko'rinadi (7 kun);
    // yakunlanganlar — bugun natija olganlar.
    const students = await this.studentIntakes
      .createQueryBuilder('s')
      .where('s.filial_id IN (:...filialIds)', { filialIds: scope.ids.length ? scope.ids : [0] })
      .andWhere(new Brackets((qb) => qb
      .where(`s.created_at >= ${DAY_START}`)
      .orWhere("s.exam_status = 'in_progress'")
      .orWhere(`(s.exam_status = 'waiting' AND s.status <> 'grouped' AND s.created_at >= ${DAY_START} - interval '7 days')`)
      .orWhere(`(s.exam_status = 'completed' AND s.status = 'testing' AND s.created_at >= ${DAY_START} - interval '7 days')`)
      .orWhere(
        `EXISTS (SELECT 1 FROM jsonb_array_elements(s.test_results) r WHERE (r->>'completed_at')::timestamptz >= ${DAY_START})`,
      )))
      .orderBy('s.created_at', 'ASC')
      .getMany();
    return {
      students: students.map((student) => ({
        id: student.id,
        fullName: student.fullName,
        phone: student.phone1,
        grade: student.grade,
        subjects: student.subjects,
        status: student.status,
        examStatus: student.examStatus,
        testSubject: student.testSubject,
        testResults: student.testResults,
        claimedCefr: student.claimedCefr,
        courses: student.courses,
        examKind: examKindOf(student.courses, catalog),
        preferredTimes: student.preferredTimes,
        cefrOutcome: student.cefrOutcome,
        psychSubmitted: student.psychFinishedAt !== null,
        createdAt: student.createdAt,
      })),
    };
  }

  /** Planshet akkaunti faqat o'ziga biriktirilgan o'quvchi uchun natija yoza oladi. */
  private async assertTabletAccess(id: string, role: string) {
    if (role !== 'tablet') return;
    const [row] = await this.dataSource.query(`SELECT 1 FROM exam_tablets WHERE student_id = $1`, [id]);
    if (!row) throw new ForbiddenException('Bu öquvçi heç bir planşetga biriktirilmagan.');
  }

  /** CEFR skill testi natijasi: tasdiqlanganlik (ikkala skill 60%+) serverda hisoblanadi. */
  async saveCefrResult(id: string, dto: CefrResultDto, role: string) {
    await this.assertTabletAccess(id, role);
    const intake = await this.studentIntakes.findOneBy({ id });
    if (!intake) throw new NotFoundException('Öquvçi topilmadi.');
    if (!intake.claimedCefr) throw new BadRequestException('Bu öquvçi uçun CEFR darajasi kiritilmagan.');
    const skills = dto.skills;
    if (new Set(skills.map((skill) => skill.skill)).size !== skills.length || skills.some((skill) => skill.correct > skill.total)) {
      throw new BadRequestException('CEFR natijasi notöğri.');
    }
    const outcome = {
      claimed: intake.claimedCefr,
      skills: skills.map(({ skill, correct, total }) => ({ skill, correct, total })),
      confirmed: skills.every((skill) => skill.correct / skill.total >= 0.6),
      finishedAt: new Date().toISOString(),
    };
    // Test qaysi fandan ekani planshet biriktirilishidan olinadi (bo'lmasa — anketadagi CEFR fani).
    const [tablet] = await this.dataSource.query(`SELECT subject FROM exam_tablets WHERE student_id = $1`, [id]);
    const subject: string | undefined = tablet?.subject ?? intake.subjects.find((name) => CEFR_SUBJECT_NAMES.includes(name));
    if (!subject) throw new BadRequestException('CEFR testi uçun fan aniqlanmadi.');

    // Natija oddiy test natijasi kabi hisobga olinadi: o'quvchi navbatdan chiqadi va guruhga biriktirilishi mumkin.
    // Daraja: cefrToGroupLevel (A1–A2 → 1, B1 → 2, B2 → 3, C1–C2 → 4; tasdiqlanmasa bir daraja past).
    const reachedLevel = cefrToGroupLevel(intake.claimedCefr, outcome.confirmed);
    const testResults = [
      ...(intake.testResults ?? []).filter((item) => item.subject !== subject),
      {
        subject,
        score: skills.reduce((sum, skill) => sum + skill.correct, 0),
        total: skills.reduce((sum, skill) => sum + skill.total, 0),
        reached_level: reachedLevel,
        completed_at: outcome.finishedAt,
        confirmed: outcome.confirmed,
      },
    ];
    const allTested = intake.subjects.every((name) => testResults.some((item) => item.subject === name));
    await this.dataSource.query(
      `UPDATE student_intakes
       SET cefr_outcome = $2::jsonb, test_results = $3::jsonb, exam_status = 'completed',
           status = CASE WHEN status = 'grouped' THEN 'grouped' WHEN $4::boolean THEN 'tested' ELSE 'testing' END
       WHERE id = $1`,
      [id, JSON.stringify(outcome), JSON.stringify(testResults), allTested],
    );
    await this.notifyDealPending(id);
    return outcome;
  }

  /** O'quvchi yo'li: anketadan birinchi to'lovgacha qadamlar (qarang: journey.ts). */
  /** O'quvchi paneli hisobi: kirish kodi va (saqlangan bo'lsa) parol, faqat menejer uchun. */
  async studentAccount(id: string) {
    await this.findOne(id);
    const rows: { accessCode: string | null; passwordEnc: string | null; hasPassword: boolean }[] = await this.dataSource.query(
      `SELECT s.access_code AS "accessCode", s.password_enc AS "passwordEnc", (s.password_hash IS NOT NULL) AS "hasPassword"
       FROM school_students s
       WHERE s.intake_id = $1 AND s.is_active = true ORDER BY s.id`,
      [id],
    );
    const issued = rows.find((row) => row.accessCode);
    // password: null bo'lsa, parol yo'q, eski (ko'rsatib bo'lmaydi) yoki o'quvchi o'zi almashtirgan.
    return {
      available: rows.length > 0,
      accessCode: issued?.accessCode ?? null,
      password: decryptPassword(issued?.passwordEnc),
      hasPassword: Boolean(issued?.hasPassword),
    };
  }

  /**
   * Yangi parol yaratadi (eskisi ishlamay qoladi); kod yo'q bo'lsa kod ham beriladi. Parol javobda bir marta qaytadi.
   * O'quvchi o'qituvchi jurnaliga hali qo'shilmagan bo'lsa (guruhga o'qituvchi biriktirilmagan), hisob ochib bo'lmaydi.
   */
  async resetStudentAccount(id: string): Promise<StudentCredentials & { fullName: string }> {
    const student = await this.findOne(id);
    const rows: { id: number; accessCode: string | null }[] = await this.dataSource.query(
      `SELECT id, access_code AS "accessCode" FROM school_students WHERE intake_id = $1 AND is_active = true ORDER BY id`,
      [id],
    );
    if (rows.length === 0) {
      throw new BadRequestException('Öquvçi paneli hali oçilmagan: öquvçi guruhga qöşilib, guruhga öqituvçi biriktirilgan bölişi kerak.');
    }
    const target = rows.find((row) => row.accessCode) ?? rows[0];
    const credentials = await issueStudentCredentials(this.dataSource, target.id, student.fullName);
    return { ...credentials, fullName: student.fullName };
  }

  async journey(id: string) {
    const student = await this.findOne(id);
    const [extra] = await this.dataSource.query(
      `SELECT (SELECT MIN(joined_at) FROM group_members WHERE student_id = $1)::text AS "joinedAt",
              (SELECT MIN(l.lesson_date) FROM lesson_journal_entries e
                 JOIN lesson_plans l ON l.id = e.lesson_id
                 JOIN school_students ss ON ss.id = e.student_id
                WHERE ss.intake_id = $1 AND e.attendance = 'present')::text AS "firstLessonAt",
              (SELECT MIN(paid_at) FROM payments WHERE student_id = $1)::text AS "firstPaymentAt"`,
      [id],
    );
    return buildJourney({
      createdAt: new Date(student.createdAt).toISOString(),
      registeredByName: student.registeredByName ?? null,
      status: student.status,
      subjects: student.subjects ?? [],
      testResults: student.testResults ?? [],
      dealStatus: student.dealStatus ?? 'pending',
      dealNote: student.dealNote ?? '',
      dealAt: student.dealAt ? new Date(student.dealAt).toISOString() : null,
      dealByName: student.dealByName ?? null,
      groups: student.groups ?? [],
      joinedAt: extra?.joinedAt ?? null,
      firstLessonAt: extra?.firstLessonAt ?? null,
      firstPaymentAt: extra?.firstPaymentAt ?? null,
    });
  }

  // ---- Kelishuv: imtihondan keyin moliyachi o'quvchi bilan kelishadi, menejer guruhga qo'yadi ----

  /** O'quvchi `tested` bo'lganda moliyachilarga bir marta xabar yuboradi (qayta-qayta emas). */
  private async notifyDealPending(id: string, manager?: { query: DataSource['query'] }) {
    const db = manager ?? this.dataSource;
    const rows = await db.query(
      `UPDATE student_intakes SET deal_notified_at = now()
       WHERE id = $1 AND status = 'tested' AND deal_status = 'pending' AND deal_notified_at IS NULL
       RETURNING full_name AS "fullName"`,
      [id],
    );
    const row = Array.isArray(rows[0]) ? rows[0][0] : rows[0];
    if (!row) return;
    await db.query(
      `INSERT INTO user_notifications (user_id, kind, title, body)
       SELECT id, 'deal_pending', 'Yangi o‘quvchi suhbat kutmoqda', $1 FROM users
       WHERE role = 'accountant' AND is_active AND filial_id = (SELECT filial_id FROM student_intakes WHERE id = $2)`,
      [`${row.fullName} imtihondan ötdi. Kurs narxlari haqida kelişing.`, id],
    );
  }

  /** Suhbat ro'yxati: `pending` (suhbat kutmoqda), `agreed` (guruh kutmoqda), `declined` (rad etilgan). */
  async dealList(filters: { deal: string; q?: string; paging?: PageParams | null }, scope: FilialScope) {
    if (!['pending', 'agreed', 'declined'].includes(filters.deal)) {
      throw new BadRequestException('Notöğri kelişuv holati.');
    }
    const term = likeTerm(filters.q);
    const where = new WhereBuilder()
      .add((p) => `s.filial_id = ANY(${p}::int[])`, scope.ids)
      .add((p) => `s.deal_status = ${p}`, filters.deal)
      .add(
        (p) =>
          `(tt_fold(s.full_name) LIKE ${p} OR s.phone1 LIKE ${p} OR s.father_phone LIKE ${p} OR s.mother_phone LIKE ${p})`,
        term,
      );
    where.raw(filters.deal === 'pending' ? `s.status = 'tested'` : `s.status <> 'grouped'`);
    const result = await queryPaged<Record<string, unknown>>(this.dataSource, {
      select: SELECT,
      countFrom: 'SELECT COUNT(*)::int AS n FROM student_intakes s',
      where,
      orderBy: filters.deal === 'pending' ? 's.created_at, s.id' : 's.deal_at DESC NULLS LAST, s.id',
      paging: filters.paging ?? null,
      legacyLimit: 500,
    });
    return result;
  }

  /**
   * Moliyachi o'quvchi/ota-ona bilan telefonda gaplashganda anketa ma'lumoti noto'g'ri ekanini aniqlasa: belgi qo'yiladi,
   * anketani to'ldirgan menejerga berilgan KPI qaytarib olinadi va menejerga sabab bilan xabar boradi.
   */
  async markDataWrong(id: string, note: string, userId: number, scope: FilialScope) {
    const text = note.trim();
    if (text.length < 3) throw new BadRequestException('Sababni yozing.');
    await this.dataSource.transaction(async (manager) => {
      const [student] = await manager.query(
        `SELECT full_name AS "fullName", status, registered_by AS "registeredBy", data_wrong_at AS "dataWrongAt"
           FROM student_intakes WHERE id = $1 AND filial_id = ANY($2::int[]) FOR UPDATE`,
        [id, scope.ids],
      );
      if (!student) throw new NotFoundException('Öquvçi topilmadi.');
      if (student.status === 'grouped') throw new ConflictException('Öquvçi guruhga qöyilgan, ma’lumotni belgilab bölmaydi.');
      if (student.dataWrongAt) throw new ConflictException('Bu öquvçi ma’lumoti allaqaçon noto‘g‘ri deb belgilangan.');
      const revoked = returnedRows<{ user_id: number; amount: number }>(
        await manager.query(
          `DELETE FROM kpi_entries WHERE rule_key = 'intake_complete' AND ref_type = 'intake' AND ref_id = $1 RETURNING user_id, amount`,
          [id],
        ),
      );
      const taken = revoked.reduce((sum, row) => sum + Number(row.amount), 0);
      await manager.query(
        `UPDATE student_intakes SET data_wrong_at = now(), data_wrong_by = $2, data_wrong_note = $3, data_wrong_kpi = $4 WHERE id = $1`,
        [id, userId, text, taken],
      );
      const recipient = student.registeredBy ?? revoked[0]?.user_id ?? null;
      if (recipient) {
        await manager.query(
          `INSERT INTO user_notifications (user_id, kind, title, body) VALUES ($1, 'data_wrong', 'Anketa ma’lumoti noto‘g‘ri', $2)`,
          [recipient, `${student.fullName}: ${text}.${taken > 0 ? ` Anketa uçun berilgan KPI (${taken.toLocaleString('ru-RU')} söm) qaytarib olindi.` : ''}`],
        );
      }
    });
    return this.findOne(id);
  }

  async dealCounts(scope: FilialScope) {
    const [row] = await this.dataSource.query(
      `SELECT COUNT(*) FILTER (WHERE deal_status = 'pending' AND status = 'tested')::int AS pending,
              COUNT(*) FILTER (WHERE deal_status = 'agreed' AND status <> 'grouped')::int AS agreed,
              COUNT(*) FILTER (WHERE deal_status = 'declined' AND status <> 'grouped')::int AS declined
       FROM student_intakes WHERE filial_id = ANY($1::int[])`,
      [scope.ids],
    );
    return row;
  }

  /** O'quvchi tanlagan kurslarning superadmin belgilagan oylik narxlari yig'indisi (so'm). */
  async coursePriceOf(studentId: string): Promise<number> {
    const [row] = await this.dataSource.query(
      `SELECT COALESCE(SUM(p.monthly_price), 0)::float8 AS price
         FROM student_intakes s JOIN course_prices p ON p.course_name = ANY(s.courses)
        WHERE s.id = $1`,
      [studentId],
    );
    return row?.price ?? 0;
  }

  async decideDeal(
    id: string,
    input: { decision: unknown; note?: unknown; price?: unknown; discountType?: unknown; discountValue?: unknown; startDate?: unknown; firstMonth?: unknown },
    userId: number,
  ) {
    let value: ReturnType<typeof validateDeal>;
    let pricing: DealPricing | null = null;
    try {
      value = validateDeal(input.decision, input.note);
    } catch (cause) {
      throw new BadRequestException(cause instanceof Error ? cause.message : 'Notöğri qaror.');
    }
    if (value.decision === 'agreed') {
      // Kurs narxini moliyachi emas, superadmin belgilaydi: moliyachi faqat chegirma beradi.
      const price = await this.coursePriceOf(id);
      if (price <= 0) throw new BadRequestException('Kurs narxi belgilanmagan. Superadmin Röyxatlar bölimida narx qöyişi kerak.');
      try {
        pricing = validatePricing({ ...input, price });
      } catch (cause) {
        throw new BadRequestException(cause instanceof Error ? cause.message : 'Notöğri narx.');
      }
    }
    await this.dataSource.transaction(async (manager) => {
      const [student] = await manager.query(
        `SELECT full_name AS "fullName", status FROM student_intakes WHERE id = $1 FOR UPDATE`,
        [id],
      );
      if (!student) throw new NotFoundException('Öquvçi topilmadi.');
      if (student.status === 'grouped') throw new ConflictException('Öquvçi allaqaçon guruhga qöyilgan.');
      if (student.status !== 'tested') throw new ConflictException('Öquvçi hali imtihonni tugatmagan.');
      await manager.query(
        `UPDATE student_intakes SET deal_status = $2, deal_note = $3, deal_by = $4, deal_at = now(),
                deal_price = $5, deal_discount_type = $6, deal_discount_value = $7, deal_monthly = $8, deal_start_date = $9, deal_first_month = $10
         WHERE id = $1`,
        [id, value.decision, value.note, userId,
          pricing?.price ?? null, pricing?.discountType ?? null, pricing ? pricing.discountValue : null, pricing?.monthly ?? null,
          pricing?.startDate ?? null, pricing?.firstMonth ?? null],
      );
      if (value.decision === 'agreed') {
        await awardKpi(manager, { userId, ruleKey: 'deal_agreed', refType: 'deal', refId: id, label: student.fullName, discountPercent: pricing && pricing.price > 0 ? (pricing.discount / pricing.price) * 100 : 0 });
        await manager.query(
          `INSERT INTO user_notifications (user_id, kind, title, body)
           SELECT id, 'deal_agreed', 'O‘quvchi guruh kutmoqda', $1 FROM users WHERE role = 'manager' AND is_active
             AND filial_id = (SELECT filial_id FROM student_intakes WHERE id = $2)`,
          [`${student.fullName} bilan kelişildi${pricing ? `: oyiga ${pricing.monthly.toLocaleString('ru-RU')} söm` : ''}${value.note ? ` (${value.note})` : ''}. Guruhga qöying.`, id],
        );
      }
    });
    return this.findOne(id);
  }

  /** Psixologik so'rovnoma javoblari: faqat saqlanadi (ball hisoblanmaydi). */
  async saveSurvey(id: string, dto: SurveyDto, role: string) {
    await this.assertTabletAccess(id, role);
    const entries = Object.entries(dto.answers);
    if (entries.length === 0 || entries.length > 50 || entries.some(([key, value]) => key.length > 40 || !Number.isInteger(value) || value < 0 || value > 9)) {
      throw new BadRequestException('Sörovnoma javoblari notöğri.');
    }
    const questions: { key: string; category: string; prompt: string; options: { text: string; flag?: boolean }[] }[] = await this.dataSource.query(
      `SELECT key, category, prompt, options FROM psych_questions WHERE is_active ORDER BY position, id`,
    );
    const kept: Record<string, number> = {};
    const snapshot: { key: string; category: string; prompt: string; answer: string; index: number; flag: boolean }[] = [];
    for (const question of questions) {
      const index = dto.answers[question.key];
      const option = Number.isInteger(index) ? question.options[index] : undefined;
      if (!option) continue;
      kept[question.key] = index;
      snapshot.push({ key: question.key, category: question.category, prompt: question.prompt, answer: option.text, index, flag: option.flag === true });
    }
    if (snapshot.length === 0) throw new BadRequestException('Sörovnoma javoblari notöğri.');
    const rows = await this.dataSource.query(
      `UPDATE student_intakes SET psych_answers = $2::jsonb, psych_snapshot = $3::jsonb, psych_finished_at = now() WHERE id = $1 RETURNING id`,
      [id, JSON.stringify(kept), JSON.stringify(snapshot)],
    );
    if (!(Array.isArray(rows[0]) ? rows[0].length : rows.length)) throw new NotFoundException('Öquvçi topilmadi.');
    return { saved: true };
  }

  /**
   * Examiner yoki menejer o'quvchi uchun testni ochadi: savollar shu zahoti
   * tuziladi va o'quvchi yozuvida saqlanadi (javoblar bilan). Test shu
   * foydalanuvchining kabinetida ishlanadi. Qayta test (boshqa fan) uchun
   * yakunlangan o'quvchi ham qabul qilinadi; davom etayotgan testni shu fan
   * bilan qayta ochish mumkin.
   */
  async startExam(id: string, subject: string, timeLimitMin?: number, minCorrect?: number) {
    const intake = await this.studentIntakes.findOneBy({ id });
    if (!intake) throw new NotFoundException('Öquvçi topilmadi.');
    if (!intake.subjects.includes(subject)) {
      throw new BadRequestException('Tanlangan fan öquvçi anketasida yöq.');
    }
    if (intake.examStatus === 'in_progress') {
      if (intake.testSubject !== subject) {
        throw new ConflictException(
          `Bu öquvçida ${intake.testSubject} testi davom etmoqda. Avval uni yakunlang yoki bekor qiling.`,
        );
      }
      return { id, subject, examStatus: 'in_progress' as const };
    }
    if (!(await this.examService.isSubjectReady(subject))) {
      throw new BadRequestException(
        'Bu fan uçun test savollari yetarli emas (har darajada kamida 5 ta faol savol kerak).',
      );
    }

    const questions = await this.examService.buildSnapshot(subject);
    const result = await this.studentIntakes
      .createQueryBuilder()
      .update(StudentIntake)
      .set({
        examStatus: 'in_progress',
        testSubject: subject,
        testQuestions: questions,
        testTimeLimitMin: timeLimitMin ?? null,
        testMinCorrect: minCorrect ?? DEFAULT_MIN_CORRECT,
        testStartedAt: null,
        status: () => "CASE WHEN status = 'grouped' THEN 'grouped' ELSE 'testing' END",
      })
      .where("id = :id AND exam_status IN ('waiting', 'completed')", { id })
      .execute();
    if (!result.affected) {
      throw new ConflictException('Öquvçi testi boşqa foydalanuvçi tomonidan boşlangan.');
    }
    return { id, subject, examStatus: 'in_progress' as const };
  }

  /** Ochilgan test savollari — to'g'ri javoblarsiz. */
  async getTest(id: string) {
    const intake = await this.studentIntakes.findOneBy({ id });
    if (!intake) throw new NotFoundException('Öquvçi topilmadi.');
    if (intake.examStatus !== 'in_progress' || !intake.testSubject || !intake.testQuestions?.length) {
      throw new ConflictException('Bu öquvçi uçun oçilgan test yöq.');
    }
    return {
      studentId: intake.id,
      fullName: intake.fullName,
      grade: intake.grade,
      subject: intake.testSubject,
      timeLimitMin: intake.testTimeLimitMin,
      minCorrect: intake.testMinCorrect,
      /** Taymer boshlangan bo'lsa qolgan soniyalar (server vaqti bo'yicha), aks holda null. */
      remainingSec: remainingSeconds(intake),
      /** Har bosqichdagi savollar soni (bankda kam bo'lsa 15 dan kam bo'lishi mumkin). */
      levelSizes: levelSizes(intake.testQuestions),
      questions: intake.testQuestions.map(({ id: questionId, prompt, choices }) => ({
        id: questionId,
        prompt,
        choices,
      })),
    };
  }

  /** O'quvchi planshetda "Testni boshlash"ni bosdi: taymer shu paytdan ketadi (bir marta). */
  async beginTest(id: string) {
    const result = await this.dataSource.query(
      `UPDATE student_intakes SET test_started_at = COALESCE(test_started_at, now())
       WHERE id = $1 AND exam_status = 'in_progress' RETURNING id`,
      [id],
    );
    if (!(Array.isArray(result[0]) ? result[0].length : result.length)) {
      throw new ConflictException('Bu öquvçi uçun oçilgan test yöq.');
    }
    const intake = await this.studentIntakes.findOneByOrFail({ id });
    return { remainingSec: remainingSeconds(intake) };
  }

  /**
   * Daraja tugaganda planshet shu yerga shu paytgacha berilgan javoblarni
   * yuboradi. Oxirgi daraja to'g'ri javoblari belgilangan minimumdan kam bo'lsa,
   * test to'xtatiladi va natija saqlanadi (keyingi darajaga o'tilmaydi).
   */
  async checkLevel(id: string, dto: CreateStudentTestResultDto) {
    const intake = await this.studentIntakes.findOneBy({ id });
    if (!intake) throw new NotFoundException('Öquvçi topilmadi.');
    if (intake.examStatus !== 'in_progress' || intake.testSubject !== dto.subject.trim()) {
      throw new ConflictException('Bu test hozir faol emas.');
    }
    const questions = intake.testQuestions ?? [];
    const minCorrect = intake.testMinCorrect;
    if (!minCorrect || findStopLevel(questions, dto.answers, minCorrect) === null) {
      return { stopped: false as const };
    }
    const result = await this.saveTestResult(id, dto);
    return { stopped: true as const, result };
  }

  /** Davom etayotgan testni bekor qiladi (natija saqlanmaydi); o'quvchi navbatga qaytadi. */
  async cancelExam(id: string) {
    const intake = await this.studentIntakes.findOneBy({ id });
    if (!intake) throw new NotFoundException('Öquvçi topilmadi.');
    if (intake.examStatus !== 'in_progress') {
      throw new ConflictException('Bu öquvçida davom etayotgan test yöq.');
    }
    const hasResults = (intake.testResults ?? []).length > 0;
    intake.examStatus = hasResults ? 'completed' : 'waiting';
    intake.testSubject = null;
    intake.testQuestions = null;
    intake.testTimeLimitMin = null;
    intake.testMinCorrect = null;
    intake.testStartedAt = null;
    if (intake.status !== 'grouped') {
      const tested = new Set((intake.testResults ?? []).map((item) => item.subject));
      intake.status = intake.subjects.length > 0 && intake.subjects.every((name) => tested.has(name))
        ? 'tested'
        : hasResults ? 'testing' : 'waiting';
    }
    await this.studentIntakes.save(intake);
    await this.notifyDealPending(id);
    return { id, examStatus: intake.examStatus, status: intake.status };
  }

  /**
   * Kelgan javoblarni SERVER tekshiradi (to'g'ri javoblar
   * o'quvchi yozuvidagi snapshot'da). Natija va daraja saqlanadi.
   */
  async saveTestResult(id: string, dto: CreateStudentTestResultDto) {
    const subject = dto.subject.trim();

    return this.dataSource.transaction(async (manager) => {
      const intake = await manager.findOne(StudentIntake, {
        where: { id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!intake) throw new NotFoundException('Öquvçi topilmadi.');
      if (intake.examStatus !== 'in_progress' || intake.testSubject !== subject) {
        throw new ConflictException('Bu test hozir faol emas.');
      }

      const questions = intake.testQuestions ?? [];
      if (!questions.length) throw new BadRequestException('Bu test uçun savollar topilmadi.');
      if (dto.answers.length > questions.length) {
        throw new BadRequestException('Javoblar soni savollar sonidan köp.');
      }
      let answers = questions.map((_, index) => dto.answers[index] ?? -1);
      let ended: 'completed' | 'stopped' | 'time' = 'completed';
      if (answers.some((answer) => answer < 0)) {
        // To'liq bo'lmagan javoblar faqat daraja sharti yoki vaqt tugaganda qabul qilinadi.
        const stopLevel = intake.testMinCorrect ? findStopLevel(questions, answers, intake.testMinCorrect) : null;
        if (stopLevel !== null) {
          ended = 'stopped';
          const cutoff = levelSizes(questions).slice(0, stopLevel).reduce((sum, size) => sum + size, 0);
          answers = answers.map((answer, index) => (index >= cutoff ? -1 : answer));
        } else if (timeExpired(intake)) {
          ended = 'time';
        } else {
          throw new BadRequestException('Barça savollarga javob bering.');
        }
      }

      const result = scoreExamAnswers(questions, answers);
      const analysis = analyzeExamAnswers(questions, answers);

      intake.testResults = [
        ...(intake.testResults ?? []).filter((item) => item.subject !== subject),
        {
          subject,
          score: result.score,
          total: result.total,
          reached_level: result.reachedLevel,
          completed_at: new Date().toISOString(),
          ended,
          analysis,
        },
      ];
      intake.examStatus = 'completed';
      intake.testStartedAt = null;

      if (intake.status !== 'grouped') {
        const tested = new Set(intake.testResults.map((item) => item.subject));
        intake.status = intake.subjects.every((name) => tested.has(name)) ? 'tested' : 'testing';
      }

      await manager.save(intake);
      await this.notifyDealPending(id, manager);
      return {
        saved: true,
        score: result.score,
        total: result.total,
        reached_level: result.reachedLevel,
        ended,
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
      const candidates: GroupCandidate[] = await this.dataSource.query(
        `SELECT g.id, g.name, g.subject, g.level, g.capacity, NOT g.is_active AS "pending",
                (SELECT COUNT(*)::int FROM group_members m WHERE m.group_id = g.id) AS "memberCount",
                (SELECT max(u.position)::int FROM school_groups sg
                   JOIN lesson_plans l ON l.group_id = sg.id AND l.lesson_date <= CURRENT_DATE
                   JOIN course_plan_units u ON u.id = l.unit_id
                  WHERE sg.admin_group_id = g.id) AS "unitsDone",
                (SELECT count(*)::int FROM course_plans p JOIN course_plan_units u ON u.plan_id = p.id
                  WHERE p.subject = g.subject AND p.status = 'active') AS "unitsTotal"
         FROM groups g
         -- Faol yoki kutilayotgan (hali ochilmagan, öquvçi yig'ilayotgan) guruhlar.
         WHERE (g.is_active = true OR (g.ended_at IS NULL AND g.activated_at IS NULL)) AND g.subject = $1 AND g.level BETWEEN $2 - 1 AND $2 + 1
           AND g.filial_id = (SELECT filial_id FROM student_intakes WHERE id = $3)
           AND NOT EXISTS (SELECT 1 FROM group_members m
                           WHERE m.group_id = g.id AND m.student_id = $3)
         ORDER BY g.name`,
        [result.subject, result.reached_level, id],
      );
      suggestions.push({
        subject: result.subject,
        level: result.reached_level,
        groups: rankGroups(candidates, result.reached_level),
      });
    }
    return suggestions;
  }
}
