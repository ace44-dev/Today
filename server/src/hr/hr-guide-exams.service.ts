import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { returnedRows } from '../common/returned-rows.js';
import type { FilialScope } from '../filials/filial-scope.js';
import { checkGeofence } from './hr-attendance-logic.js';
import { parseWindow, placeLabel, windowLabel, windowState, type ExamMode } from './hr-exam-session-logic.js';
import { cleanGuidePlan, guideExamNoticeText, guideExamTitle, offlineGeoError, type GuidePlanItem } from './hr-guide-exam-logic.js';
import { HrNotifyService } from './hr-notify.service.js';
import { lessonQid } from './hr-probation-logic.js';
import { HrProbationService } from './hr-probation.service.js';
import { buildItems, pickQuestions, shuffle, type BankQuestion, type TestItem } from './hr-test-logic.js';
import { HrTestsService, publicItems } from './hr-tests.service.js';
import type { QuizQuestion } from './hr-course-logic.js';
import type { CreateGuideExamDto } from './dto/test.dto.js';

type Coords = { lat?: number | null; lng?: number | null; accuracy?: number | null };
/** Xodim vaqti tugaganidan shuncha keyin ham yakunlanmagan imtihon o'zi yopiladi (internet uzilsa javoblar yo'qolmasligi uchun kutiladi). */
const AUTO_CLOSE_MIN = 15;

/**
 * Yo'riqnoma bo'yicha imtihon: HR yo'riqnoma darslaridan mavzu va savol sonini tanlab, vaqt va joyni belgilaydi.
 * Xodim HR botida topshiradi; markazdagi imtihon faqat filial ichida boshlanadi. Natija `hr_tests` (kind 'guide').
 */
@Injectable()
export class HrGuideExamsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(HrGuideExamsService.name);
  private timer?: NodeJS.Timeout;

  constructor(
    private readonly dataSource: DataSource,
    private readonly notify: HrNotifyService,
    private readonly probation: HrProbationService,
    private readonly tests: HrTestsService,
  ) {}

  onModuleInit() {
    this.timer = setInterval(() => void this.closeExpired().catch((error) => this.logger.warn(`Yo‘riqnoma imtihoni: ${error instanceof Error ? error.message : error}`)), 10 * 60_000);
  }

  onModuleDestroy() { if (this.timer) clearInterval(this.timer); }

  private scopeSql(scope: FilialScope, param: string) {
    return scope.all ? `(e.filial_id = ANY(${param}::int[]) OR e.filial_id IS NULL)` : `e.filial_id = ANY(${param}::int[])`;
  }

  /** Boshlash vaqti o'tib boshlanmagani "kirmadi"; boshlab, o'z vaqti tugagach ham yakunlamagani yopiladi. */
  async closeExpired(): Promise<void> {
    await this.dataSource.query(
      `UPDATE hr_guide_exam_assignments a SET status = 'missed' FROM hr_guide_exams x
        WHERE x.id = a.exam_id AND a.status = 'pending' AND x.ends_at < now()`);
    const stale = (await this.dataSource.query(
      `SELECT a.employee_id AS "employeeId", a.test_id AS "testId" FROM hr_guide_exam_assignments a
         JOIN hr_guide_exams x ON x.id = a.exam_id JOIN hr_tests t ON t.id = a.test_id
        WHERE a.status = 'started' AND t.status = 'active'
          AND t.started_at + make_interval(mins => coalesce(t.duration_min, 0) + $1) < now() AND x.ends_at < now()`, [AUTO_CLOSE_MIN],
    )) as { employeeId: number; testId: number }[];
    for (const row of stale) await this.tests.finish(row.employeeId, row.testId, []).catch(() => undefined);
  }

  /** Mavzular: nashr qilingan yo'riqnoma darslari va ulardagi savollar soni. */
  topics() { return this.probation.topics(); }

  async create(userId: number, scope: FilialScope, dto: CreateGuideExamDto) {
    const topics = await this.probation.topics();
    const available = new Map(topics.map((t) => [t.lessonId, t.available]));
    const { plan, error } = cleanGuidePlan(dto.plan, available);
    if (error) throw new BadRequestException(error);
    const ids = await this.targetIds(scope, dto.positionIds, dto.employeeIds);
    if (!ids.length) throw new BadRequestException('Tanlangan lavozimda yoki ro‘yxatda faol xodim yöq.');

    const { startsAt, endsAt } = parseWindow(dto.schedule.date, dto.schedule.from, dto.schedule.to);
    const mode: ExamMode = dto.schedule.mode;
    let filialName: string | null = null;
    if (mode === 'offline') {
      if (!dto.schedule.filialId) throw new BadRequestException('Markazdagi imtihon uçun filialni tanlang.');
      const [filial] = await this.dataSource.query(`SELECT name FROM filials WHERE id = $1`, [dto.schedule.filialId]);
      if (!filial) throw new NotFoundException('Filial topilmadi.');
      filialName = filial.name;
    }
    const room = mode === 'offline' ? dto.schedule.room?.trim() || null : null;
    const titleOf = new Map(topics.map((t) => [t.lessonId, t.title]));
    const title = guideExamTitle(plan.map((p) => titleOf.get(p.lessonId) ?? ''));

    const created = await this.dataSource.transaction(async (manager) => {
      const [exam] = await manager.query(
        `INSERT INTO hr_guide_exams (title, plan, pass_percent, duration_min, starts_at, ends_at, mode, filial_id, room, created_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING id`,
        [title, JSON.stringify(plan), dto.passPercent, dto.durationMin, startsAt, endsAt, mode, mode === 'offline' ? dto.schedule.filialId : null, room, userId]);
      await manager.query(
        `INSERT INTO hr_guide_exam_assignments (exam_id, employee_id) SELECT $1, unnest($2::int[]) ON CONFLICT DO NOTHING`, [exam.id, ids]);
      return exam.id as number;
    });
    void this.notify.toEmployees(ids, guideExamNoticeText(title, windowLabel(startsAt, endsAt), dto.durationMin, placeLabel(mode, filialName, room), dto.passPercent));
    return { id: created, title, employees: ids.length };
  }

  /** Lavozim bo'yicha va/yoki tanlangan xodimlar: faqat faol yoki sinovdagilar, HR filial doirasida. */
  private async targetIds(scope: FilialScope, positionIds: number[], employeeIds: number[]): Promise<number[]> {
    if (!positionIds.length && !employeeIds.length) throw new BadRequestException('Kimga: lavozimni yoki xodimlarni tanlang.');
    const rows = (await this.dataSource.query(
      `SELECT e.id FROM employees e
        WHERE e.status IN ('active', 'probation') AND ${this.scopeSql(scope, '$3')}
          AND (e.position_id = ANY($1::int[]) OR e.id = ANY($2::int[]))`, [positionIds, employeeIds, scope.ids],
    )) as { id: number }[];
    return rows.map((r) => r.id);
  }

  async list(scope: FilialScope) {
    await this.closeExpired();
    return this.dataSource.query(
      `SELECT x.id, x.title, x.pass_percent AS "passPercent", x.duration_min AS "durationMin", x.starts_at AS "startsAt", x.ends_at AS "endsAt",
              x.mode, x.room, f.name AS "filialName", (SELECT coalesce(sum((p->>'count')::int), 0) FROM jsonb_array_elements(x.plan) p)::int AS "questionCount",
              count(a.id)::int AS total,
              count(a.id) FILTER (WHERE a.status = 'done')::int AS done,
              count(a.id) FILTER (WHERE a.status = 'done' AND t.passed)::int AS passed,
              count(a.id) FILTER (WHERE a.status = 'missed')::int AS missed
         FROM hr_guide_exams x
         JOIN hr_guide_exam_assignments a ON a.exam_id = x.id AND a.status <> 'cancelled'
         JOIN employees e ON e.id = a.employee_id AND ${this.scopeSql(scope, '$1')}
         LEFT JOIN hr_tests t ON t.id = a.test_id
         LEFT JOIN filials f ON f.id = x.filial_id
        WHERE x.cancelled_at IS NULL
        GROUP BY x.id, f.name ORDER BY x.starts_at DESC LIMIT 100`, [scope.ids]);
  }

  async detail(id: number, scope: FilialScope) {
    await this.closeExpired();
    const [exam] = await this.dataSource.query(`SELECT id, title, plan, pass_percent AS "passPercent" FROM hr_guide_exams WHERE id = $1 AND cancelled_at IS NULL`, [id]);
    if (!exam) throw new NotFoundException('Imtihon topilmadi.');
    const people = await this.dataSource.query(
      `SELECT a.id, a.status, e.id AS "employeeId", concat_ws(' ', e.last_name, e.first_name) AS name, p.name AS "positionName", f.name AS "filialName",
              t.percent, t.passed, t.correct_count AS correct, t.total, t.finished_at AS "finishedAt"
         FROM hr_guide_exam_assignments a JOIN employees e ON e.id = a.employee_id AND ${this.scopeSql(scope, '$2')}
         LEFT JOIN hr_positions p ON p.id = e.position_id LEFT JOIN filials f ON f.id = e.filial_id
         LEFT JOIN hr_tests t ON t.id = a.test_id
        WHERE a.exam_id = $1 AND a.status <> 'cancelled' ORDER BY name`, [id, scope.ids]);
    const titles = new Map((await this.probation.topics()).map((t) => [t.lessonId, `${t.guideTitle} › ${t.title}`]));
    const plan = (exam.plan as GuidePlanItem[]).map((p) => ({ ...p, title: titles.get(p.lessonId) ?? 'Öçirilgan dars' }));
    return { id: exam.id as number, title: exam.title as string, passPercent: exam.passPercent as number, plan, people };
  }

  /** Bekor qilish: hali boshlamaganlar uchun imtihon yo'qoladi, jarima yozilmaydi. */
  async cancel(id: number, scope: FilialScope) {
    const [exam] = await this.dataSource.query(`SELECT id FROM hr_guide_exams WHERE id = $1 AND cancelled_at IS NULL`, [id]);
    if (!exam) throw new NotFoundException('Imtihon topilmadi.');
    const rows = returnedRows(await this.dataSource.query(
      `UPDATE hr_guide_exam_assignments a SET status = 'cancelled' FROM employees e
        WHERE e.id = a.employee_id AND a.exam_id = $1 AND a.status IN ('pending', 'missed') AND ${this.scopeSql(scope, '$2')} RETURNING a.id`, [id, scope.ids]));
    const [left] = await this.dataSource.query(`SELECT count(*)::int AS n FROM hr_guide_exam_assignments WHERE exam_id = $1 AND status <> 'cancelled'`, [id]);
    if (left.n === 0) await this.dataSource.query(`UPDATE hr_guide_exams SET cancelled_at = now() WHERE id = $1`, [id]);
    return { cancelled: rows.length };
  }

  /** Xodimning HR botidagi ro'yxati: kutilayotgan, boshlangan va oxirgi 30 kundagilar. */
  async mine(employeeId: number) {
    await this.closeExpired();
    return this.dataSource.query(
      `SELECT a.id, a.status, x.title, x.starts_at AS "startsAt", x.ends_at AS "endsAt", x.duration_min AS "durationMin", x.pass_percent AS "passPercent",
              x.mode, x.room, f.name AS "filialName", t.percent, t.passed,
              (SELECT coalesce(sum((p->>'count')::int), 0) FROM jsonb_array_elements(x.plan) p)::int AS "questionCount"
         FROM hr_guide_exam_assignments a JOIN hr_guide_exams x ON x.id = a.exam_id AND x.cancelled_at IS NULL
         LEFT JOIN filials f ON f.id = x.filial_id LEFT JOIN hr_tests t ON t.id = a.test_id
        WHERE a.employee_id = $1 AND a.status <> 'cancelled' AND (a.status IN ('pending', 'started') OR x.ends_at > now() - interval '30 days')
        ORDER BY (a.status IN ('pending', 'started')) DESC, x.starts_at DESC LIMIT 20`, [employeeId],
    ).then((rows: Array<{ mode: ExamMode; filialName: string | null; room: string | null }>) =>
      rows.map((row) => ({ ...row, place: placeLabel(row.mode, row.filialName, row.room) })));
  }

  /**
   * Boshlash yoki davom ettirish. Boshlash vaqti kelmagan yoki o'tgan imtihon boshlanmaydi; markazdagi imtihon faqat filial ichida.
   * Xodim boshlash oralig'ida istalgan paytda boshlaydi va o'zi boshlagan paytdan to'liq vaqt oladi (hamma bir vaqtda boshlay olmaydi).
   */
  async start(employeeId: number, assignmentId: number, coords: Coords) {
    const [row] = await this.dataSource.query(
      `SELECT a.id, a.status, a.test_id AS "testId", x.title, x.plan, x.pass_percent AS "passPercent", x.duration_min AS "durationMin",
              x.starts_at AS "startsAt", x.ends_at AS "endsAt", x.mode, f.geo_lat::float8 AS lat, f.geo_lng::float8 AS lng, f.geo_radius_m AS "radiusM"
         FROM hr_guide_exam_assignments a JOIN hr_guide_exams x ON x.id = a.exam_id AND x.cancelled_at IS NULL
         LEFT JOIN filials f ON f.id = x.filial_id
        WHERE a.id = $1 AND a.employee_id = $2`, [assignmentId, employeeId]);
    if (!row || row.status === 'cancelled') throw new NotFoundException('Imtihon topilmadi.');
    if (row.status === 'done') throw new ConflictException('Bu imtihon allaqaçon topşirilgan.');
    if (row.status === 'missed') throw new ConflictException('Imtihon vaqti tugagan: siz kirmadingiz.');

    if (row.status === 'started' && row.testId) {
      const [test] = await this.dataSource.query(
        `SELECT id, items, duration_min AS "durationMin", EXTRACT(EPOCH FROM now() - started_at)::int AS "elapsedSec" FROM hr_tests WHERE id = $1 AND status = 'active'`, [row.testId]);
      if (!test) throw new ConflictException('Bu imtihon allaqaçon topşirilgan.');
      return { id: test.id as number, kind: 'guide' as const, paperTitle: row.title as string, durationMin: test.durationMin as number | null, elapsedSec: test.elapsedSec as number, items: publicItems(test.items as TestItem[]) };
    }

    const startsAt = new Date(row.startsAt); const endsAt = new Date(row.endsAt);
    const state = windowState(new Date(), startsAt, endsAt);
    if (state === 'early') throw new BadRequestException(`Imtihon ${windowLabel(startsAt, endsAt)} oralig‘ida oçiladi.`);
    if (state === 'closed') { await this.closeExpired(); throw new ConflictException('Imtihon vaqti tugagan: siz kirmadingiz.'); }
    if (row.mode === 'offline') {
      const hasPoint = row.lat !== null && row.lng !== null;
      const geo = checkGeofence({ lat: coords.lat, lng: coords.lng, accuracyM: coords.accuracy }, hasPoint ? { lat: row.lat, lng: row.lng, radiusM: row.radiusM ?? 150 } : null);
      const geoError = offlineGeoError(geo, hasPoint);
      if (geoError) throw new BadRequestException(geoError);
    }

    const plan = row.plan as GuidePlanItem[];
    const lessons = (await this.dataSource.query(
      `SELECT l.id, l.quiz FROM hr_guide_lessons l JOIN hr_guides g ON g.id = l.guide_id WHERE l.id = ANY($1::int[])`, [plan.map((p) => p.lessonId)],
    )) as { id: number; quiz: QuizQuestion[] | null }[];
    const bankOf = new Map<number, BankQuestion[]>(lessons.map((l) => [
      l.id, (l.quiz ?? []).map((q, i) => ({ id: lessonQid(l.id, i), level: null, text: q.text, options: q.options, correct: q.correct })),
    ]));
    const items = buildItems(shuffle(plan.flatMap((p) => pickQuestions(bankOf.get(p.lessonId) ?? [], p.count, new Set()))));
    if (!items.length) throw new BadRequestException('Imtihon mavzularida savol qolmagan. HR bilan boğlaning.');
    // Eski yozuvda vaqt bo'lmasa, boshlash oralig'i tugaguncha.
    const durationMin = (row.durationMin as number | null) ?? Math.max(1, Math.floor((endsAt.getTime() - Date.now()) / 60_000));

    try {
      return await this.dataSource.transaction(async (manager) => {
        const [lock] = await manager.query(`SELECT status FROM hr_guide_exam_assignments WHERE id = $1 FOR UPDATE`, [assignmentId]);
        if (lock.status !== 'pending') throw new ConflictException('Imtihon allaqaçon boşlangan.');
        const [test] = await manager.query(
          `INSERT INTO hr_tests (employee_id, kind, probation_id, items, total, pass_percent, paper_id, paper_title, duration_min)
           VALUES ($1, 'guide', NULL, $2, $3, $4, NULL, $5, $6) RETURNING id`,
          [employeeId, JSON.stringify(items), items.length, row.passPercent, row.title, durationMin]);
        await manager.query(`UPDATE hr_guide_exam_assignments SET status = 'started', test_id = $2 WHERE id = $1`, [assignmentId, test.id]);
        return { id: test.id as number, kind: 'guide' as const, paperTitle: row.title as string, durationMin, elapsedSec: 0, items: publicItems(items) };
      });
    } catch (error) {
      if ((error as { code?: string })?.code === '23505') throw new ConflictException('Sizda boşqa test oçiq. Avval uni yakunlang.');
      throw error;
    }
  }
}
