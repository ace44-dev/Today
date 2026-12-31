import type { FilialScope } from '../filials/filial-scope.js';
import { userInScope } from '../filials/user-scope.js';
import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { DataSource } from 'typeorm';
import { STAFF_ROLES } from '../auth/roles.js';
import { recordKpi } from '../kpi/kpi-rules.js';
import { KPI_ROLES } from '../kpi/kpi.dto.js';
import { UploadsService } from '../uploads/uploads.service.js';
import { cleanStepFiles, MAX_STEP_FILES, TASK_FILE_URL, type StepFile } from './task-files.js';
import { purgeUnusedTaskFiles } from './task-file-purge.js';
/** Vazifa oladigan rollar: tizimga kira oladigan barcha xodimlar (o'quvchilar bundan tashqari). */
/** Vazifa olishi mumkin bo'lganlar: planshet akkaunti shaxs emas, unga vazifa berilmaydi. */
const ASSIGNEE_ROLES: readonly string[] = STAFF_ROLES.filter((role) => role !== 'tablet');
/** Vazifa beradigan (superadmin bo'lmagan) rollar va ularga topshirish mumkin bo'lgan rollar. */
const ASSIGNER_TARGETS: Record<string, readonly string[]> = {
  manager: ['teacher'],
  head_manager: ['manager', 'examiner', 'teacher'],
  head_teacher: ['teacher', 'support_teacher'],
  chief_accountant: ['accountant'],
};
export const MAX_KPI = 500_000_000;
/** Vazifaga biriktiriladigan rasmlar: faqat `POST /uploads/image` qaytargan o'zimizning fayllar (tashqi havola emas). */
export const MAX_TASK_IMAGES = 6;
export const TASK_IMAGE_URL = /^\/uploads\/[a-z0-9]+-[a-f0-9]{16}\.(jpg|png|webp)$/;

export class TaskFileDto {
  @IsString()
  @Matches(TASK_FILE_URL, { message: 'Fayl manzili noto‘g‘ri: avval faylni yuklang.' })
  url: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  name: string = '';
}

export class TaskStepDto {
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  title: string;

  /** Bosqichga biriktirilgan rasm, video, PDF yoki Office fayllar. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_STEP_FILES)
  @ValidateNested({ each: true })
  @Type(() => TaskFileDto)
  files?: TaskFileDto[];
}

/** Mavjud bosqichning fayllarini almashtirish (bo'sh ro'yxat hammasini olib tashlaydi). */
export class StepFilesDto {
  @Type(() => Number)
  @IsInt()
  id: number;

  @IsArray()
  @ArrayMaxSize(MAX_STEP_FILES)
  @ValidateNested({ each: true })
  @Type(() => TaskFileDto)
  files: TaskFileDto[];
}

export class CreateTaskDto {
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  title: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  /** Bitta xodimga beriladi; `assigneeRole` berilsa bu maydon kerak emas. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  assigneeId?: number;

  /** Butun rolga: shu roldagi har bir faol xodimga alohida vazifa yaratiladi (o'qituvchilarning hammasiga va hokazo). */
  @IsOptional()
  @IsIn(ASSIGNEE_ROLES)
  assigneeRole?: string;

  /** Vazifa 100% bajarilganda xodimga yoziladigan KPI (so'm). Faqat superadmin belgilaydi. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_KPI)
  kpiAmount?: number;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  dueDate?: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => TaskStepDto)
  steps: TaskStepDto[];

  /** Biriktirilgan rasmlar (`/uploads/...`), eng ko'pi 6 ta. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_TASK_IMAGES)
  @Matches(TASK_IMAGE_URL, { each: true, message: 'Rasm manzili noto‘g‘ri: avval rasmni yuklang.' })
  images?: string[];
}

export class UpdateTaskDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  title?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  assigneeId?: number;

  /** Faqat superadmin va faqat bajarilmagan vazifada o'zgartiriladi. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_KPI)
  kpiAmount?: number;

  /** Bo'sh qator ('') muddatni olib tashlaydi. */
  @IsOptional()
  @Matches(/^(\d{4}-\d{2}-\d{2})?$/)
  dueDate?: string;

  /** Mavjud bosqichlar oxiriga qo'shiladi. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => TaskStepDto)
  addSteps?: TaskStepDto[];

  /** Mavjud bosqichlarning fayllari. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => StepFilesDto)
  stepFiles?: StepFilesDto[];

  /** To'liq yangi ro'yxat: berilsa mavjud rasmlar shu ro'yxatga almashadi (bo'sh ro'yxat hammasini olib tashlaydi). */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_TASK_IMAGES)
  @Matches(TASK_IMAGE_URL, { each: true, message: 'Rasm manzili noto‘g‘ri: avval rasmni yuklang.' })
  images?: string[];
}

export type TaskStatus = 'pending' | 'in_progress' | 'completed';

interface TaskRow {
  id: number;
  title: string;
  description: string;
  assigneeId: number;
  assigneeName: string;
  assigneeRole: string;
  createdByName: string | null;
  createdById: number | null;
  dueDate: string | null;
  createdAt: string;
  kpiAmount: number;
  kpiAwarded: boolean;
  images: string[];
  steps: Array<{ id: number; position: number; title: string; completedAt: string | null; files: StepFile[] }>;
}

const TASK_SELECT = `
  SELECT t.id, t.title, t.description,
    t.assignee_id AS "assigneeId", a.full_name AS "assigneeName", a.role AS "assigneeRole",
    c.full_name AS "createdByName", t.created_by AS "createdById", to_char(t.due_date, 'YYYY-MM-DD') AS "dueDate",
    t.created_at AS "createdAt", t.kpi_amount AS "kpiAmount", t.images,
    EXISTS (SELECT 1 FROM kpi_entries k WHERE k.rule_key = 'task' AND k.ref_type = 'task' AND k.ref_id = t.id::text) AS "kpiAwarded",
    COALESCE((
      SELECT json_agg(json_build_object('id', s.id, 'position', s.position, 'title', s.title,
        'completedAt', s.completed_at, 'files', s.attachments) ORDER BY s.position)
      FROM task_steps s WHERE s.task_id = t.id
    ), '[]'::json) AS steps
  FROM tasks t
  JOIN users a ON a.id = t.assignee_id
  LEFT JOIN users c ON c.id = t.created_by`;

function present(row: TaskRow) {
  const done = row.steps.filter((step) => step.completedAt).length;
  const total = row.steps.length;
  const status: TaskStatus = done === 0 ? 'pending' : done === total ? 'completed' : 'in_progress';
  const today = new Date().toISOString().slice(0, 10);
  return {
    ...row,
    status,
    doneSteps: done,
    totalSteps: total,
    progress: total ? Math.round((done / total) * 100) : 0,
    overdue: status !== 'completed' && row.dueDate !== null && row.dueDate < today,
  };
}

@Injectable()
export class TasksService {
  constructor(private readonly dataSource: DataSource, private readonly uploads: UploadsService) {}

  /** Rasm ro'yxatini takrorlarsiz tozalaydi. */
  private cleanImages(images: string[] | undefined): string[] {
    return [...new Set((images ?? []).map((url) => url.trim()))];
  }

  /** Vazifadan olib tashlangan rasm faylini diskdan o'chiradi, lekin boshqa vazifa (rolga berilgan nusxalar) hali ishlatsa tegmaydi. */
  private purgeUnusedImages(urls: string[]) {
    return purgeUnusedTaskFiles(this.dataSource, this.uploads, urls);
  }

  /** Superadmin hammasini, menejer o'ziga berilgan va o'zi bergan vazifalarni, boshqalar faqat o'ziga berilganlarni ko'radi. */
  async list(user: { sub: number; role: string }, scope: FilialScope, filters: { assigneeId?: number; status?: string } = {}) {
    const params: unknown[] = [scope.ids];
    const where: string[] = [`EXISTS (SELECT 1 FROM users au WHERE au.id = t.assignee_id AND ${userInScope('au', '$1', scope)})`];
    if (user.role in ASSIGNER_TARGETS) {
      params.push(user.sub);
      where.push(`(t.assignee_id = $${params.length} OR t.created_by = $${params.length})`);
      if (filters.assigneeId) {
        params.push(filters.assigneeId);
        where.push(`t.assignee_id = $${params.length}`);
      }
    } else if (user.role !== 'superadmin') {
      params.push(user.sub);
      where.push(`t.assignee_id = $${params.length}`);
    } else if (filters.assigneeId) {
      params.push(filters.assigneeId);
      where.push(`t.assignee_id = $${params.length}`);
    }
    const rows: TaskRow[] = await this.dataSource.query(
      `${TASK_SELECT} ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY t.created_at DESC, t.id DESC LIMIT 500`,
      params,
    );
    const items = rows.map(present);
    return filters.status ? items.filter((task) => task.status === filters.status) : items;
  }

  /** Direktor uchun hisobot: umumiy holat va xodimlar kesimida. */
  async stats(scope: FilialScope) {
    const rows: Array<{
      assigneeId: number; fullName: string; role: string;
      total: number; completed: number; inProgress: number; pending: number; overdue: number;
      avgHours: number | null;
    }> = await this.dataSource.query(`
      WITH t AS (
        SELECT t.id, t.assignee_id, t.due_date,
          COUNT(s.id)::int AS total_steps,
          COUNT(s.completed_at)::int AS done_steps,
          MAX(s.completed_at) AS finished_at, t.created_at
        FROM tasks t LEFT JOIN task_steps s ON s.task_id = t.id
        GROUP BY t.id
      )
      SELECT u.id AS "assigneeId", u.full_name AS "fullName", u.role,
        COUNT(t.id)::int AS total,
        COUNT(*) FILTER (WHERE t.total_steps > 0 AND t.done_steps = t.total_steps)::int AS completed,
        COUNT(*) FILTER (WHERE t.done_steps > 0 AND t.done_steps < t.total_steps)::int AS "inProgress",
        COUNT(*) FILTER (WHERE t.done_steps = 0)::int AS pending,
        COUNT(*) FILTER (WHERE t.done_steps < t.total_steps AND t.due_date < CURRENT_DATE)::int AS overdue,
        ROUND((AVG(EXTRACT(EPOCH FROM (t.finished_at - t.created_at)) / 3600)
          FILTER (WHERE t.total_steps > 0 AND t.done_steps = t.total_steps))::numeric, 1)::float AS "avgHours"
      FROM users u JOIN t ON t.assignee_id = u.id
      WHERE ${userInScope('u', '$1', scope)}
      GROUP BY u.id ORDER BY total DESC, u.full_name`, [scope.ids]);
    const totals = rows.reduce(
      (sum, row) => ({
        total: sum.total + row.total,
        completed: sum.completed + row.completed,
        inProgress: sum.inProgress + row.inProgress,
        pending: sum.pending + row.pending,
        overdue: sum.overdue + row.overdue,
      }),
      { total: 0, completed: 0, inProgress: 0, pending: 0, overdue: 0 },
    );
    return {
      totals: { ...totals, completionRate: totals.total ? Math.round((totals.completed / totals.total) * 100) : 0 },
      byAssignee: rows.map((row) => ({
        ...row,
        completionRate: row.total ? Math.round((row.completed / row.total) * 100) : 0,
      })),
    };
  }

  private async getRow(id: number): Promise<TaskRow> {
    const [row] = await this.dataSource.query(`${TASK_SELECT} WHERE t.id = $1`, [id]);
    if (!row) throw new NotFoundException('Vazifa topilmadi.');
    return row;
  }

  async get(id: number, user: { sub: number; role: string }) {
    const row = await this.getRow(id);
    if (user.role !== 'superadmin' && row.assigneeId !== user.sub && !(user.role in ASSIGNER_TARGETS && row.createdById === user.sub)) {
      throw new ForbiddenException('Bu vazifa sizga berilmagan.');
    }
    return present(row);
  }

  /** Menejer faqat o'zi bergan vazifani o'zgartira/o'chira oladi; superadmin hammasini. */
  private async assertCanManage(taskId: number, actor: { sub: number; role: string }) {
    const row = await this.getRow(taskId);
    if (actor.role !== 'superadmin' && row.createdById !== actor.sub) {
      throw new ForbiddenException('Faqat özingiz bergan vazifani özgartira olasiz.');
    }
    return row;
  }

  /** Vazifa berish mumkin bo'lgan rollar: superadmin — hamma xodim, menejer — faqat o'qituvchilar. */
  private assigneeRolesFor(actorRole: string): readonly string[] {
    return ASSIGNER_TARGETS[actorRole] ?? ASSIGNEE_ROLES;
  }

  /** Vazifa berish mumkin bo'lgan faol xodimlar. */
  assignees(actorRole: string, scope: FilialScope) {
    return this.dataSource.query(
      `SELECT id, full_name AS "fullName", role FROM users u
       WHERE is_active = true AND role = ANY($1) AND ${userInScope('u', '$2', scope)} ORDER BY role, full_name`,
      [this.assigneeRolesFor(actorRole), scope.ids],
    );
  }

  async create(dto: CreateTaskDto, actor: { sub: number; role: string }, scope: FilialScope) {
    const creatorId = actor.sub;
    const kpiAmount = dto.kpiAmount ?? 0;
    if (kpiAmount > 0 && actor.role !== 'superadmin') throw new ForbiddenException('KPI summasini faqat superadmin belgilaydi.');
    if (!dto.assigneeId && !dto.assigneeRole) throw new BadRequestException('Xodimni yoki rolni tanlang.');
    if (dto.assigneeRole && !this.assigneeRolesFor(actor.role).includes(dto.assigneeRole)) {
      throw new BadRequestException('Bu rolga vazifa bera olmaysiz.');
    }
    const assignees: Array<{ id: number; role: string }> = dto.assigneeRole
      ? await this.dataSource.query(`SELECT id, role FROM users u WHERE is_active = true AND role = $1 AND ${userInScope('u', '$2', scope)} ORDER BY full_name`, [dto.assigneeRole, scope.ids])
      : await this.dataSource.query(`SELECT id, role FROM users u WHERE id = $1 AND is_active = true AND role = ANY($2) AND ${userInScope('u', '$3', scope)}`, [
          dto.assigneeId,
          this.assigneeRolesFor(actor.role),
          scope.ids,
        ]);
    if (!assignees.length) throw new BadRequestException(dto.assigneeRole ? 'Bu rolda faol xodim yöq.' : 'Vazifa beriladigan xodim topilmadi.');
    if (kpiAmount > 0 && assignees.some((person) => !(KPI_ROLES as readonly string[]).includes(person.role))) {
      throw new BadRequestException('Bu rol uçun KPI berilmaydi: KPI summasini olib taşlang yoki KPI rolini tanlang.');
    }
    const steps = dto.steps
      .map((step) => ({ title: step.title.trim(), files: JSON.stringify(cleanStepFiles(step.files)) }))
      .filter((step) => step.title);
    const titles = steps.map((step) => step.title);
    if (!titles.length) throw new BadRequestException('Kamida bitta bosqiç kiriting.');

    const images = JSON.stringify(this.cleanImages(dto.images));
    const taskIds = await this.dataSource.transaction(async (manager) => {
      const ids: number[] = [];
      for (const person of assignees) {
        const [task] = await manager.query(
          `INSERT INTO tasks (title, description, assignee_id, created_by, due_date, kpi_amount, images)
           VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb) RETURNING id`,
          [dto.title.trim(), (dto.description ?? '').trim(), person.id, creatorId, dto.dueDate ?? null, kpiAmount, images],
        );
        for (const [index, step] of steps.entries()) {
          await manager.query(`INSERT INTO task_steps (task_id, position, title, attachments) VALUES ($1, $2, $3, $4::jsonb)`, [task.id, index + 1, step.title, step.files]);
        }
        await manager.query(
          `INSERT INTO user_notifications (user_id, kind, title, body, task_id) VALUES ($1, 'task_assigned', $2, $3, $4)`,
          [
            person.id,
            `Yangi vazifa: ${dto.title.trim()}`,
            `${titles.length} ta bosqiç${dto.dueDate ? `, muddat: ${dto.dueDate}` : ''}${kpiAmount > 0 ? `, bajarsangiz KPI: ${new Intl.NumberFormat('uz-UZ').format(kpiAmount)} söm` : ''}.`,
            task.id,
          ],
        );
        ids.push(task.id as number);
      }
      return ids;
    });
    return Promise.all(taskIds.map(async (id) => present(await this.getRow(id))));
  }

  async update(id: number, dto: UpdateTaskDto, actor: { sub: number; role: string }, scope: FilialScope) {
    const actorId = actor.sub;
    const task = await this.assertCanManage(id, actor);
    if (dto.kpiAmount !== undefined && dto.kpiAmount !== task.kpiAmount) {
      if (actor.role !== 'superadmin') throw new ForbiddenException('KPI summasini faqat superadmin özgartiradi.');
      if (task.kpiAwarded || task.steps.every((step) => step.completedAt)) {
        throw new BadRequestException('Bajarilgan vazifaning KPI summasini özgartirib bölmaydi.');
      }
      if (dto.kpiAmount > 0 && !(KPI_ROLES as readonly string[]).includes(task.assigneeRole)) {
        throw new BadRequestException('Bu xodim roli uçun KPI berilmaydi.');
      }
    }
    const newSteps = (dto.addSteps ?? [])
      .map((step) => ({ title: step.title.trim(), files: cleanStepFiles(step.files) }))
      .filter((step) => step.title);
    const newTitles = newSteps.map((step) => step.title);
    const ownSteps = new Map(task.steps.map((step) => [step.id, step]));
    const fileChanges = (dto.stepFiles ?? []).map((change) => {
      if (!ownSteps.has(change.id)) throw new BadRequestException('Bosqiç bu vazifaga tegişli emas.');
      return { id: change.id, files: cleanStepFiles(change.files) };
    });
    const reassigned = dto.assigneeId !== undefined && dto.assigneeId !== task.assigneeId;
    if (task.steps.length + newTitles.length > 30) throw new BadRequestException('Bosqiçlar soni 30 tadan oşmasin.');
    if (reassigned) {
      const [assignee] = await this.dataSource.query(
        `SELECT id, role FROM users u WHERE id = $1 AND is_active = true AND role = ANY($2) AND ${userInScope('u', '$3', scope)}`,
        [dto.assigneeId, this.assigneeRolesFor(actor.role), scope.ids],
      );
      if (!assignee) throw new BadRequestException('Vazifa beriladigan xodim topilmadi.');
      if ((dto.kpiAmount ?? task.kpiAmount) > 0 && !(KPI_ROLES as readonly string[]).includes(assignee.role)) {
        throw new BadRequestException('KPI berilgan vazifani KPI olmaydigan rolga ötkazib bölmaydi.');
      }
    }

    await this.dataSource.transaction(async (manager) => {
      await manager.query(
        `UPDATE tasks SET title = COALESCE($2, title), description = COALESCE($3, description),
           due_date = CASE WHEN $4::boolean THEN $5::date ELSE due_date END,
           assignee_id = COALESCE($6, assignee_id), kpi_amount = COALESCE($7, kpi_amount),
           images = COALESCE($8::jsonb, images), updated_at = now()
         WHERE id = $1`,
        [
          id,
          dto.title?.trim() ?? null,
          dto.description?.trim() ?? null,
          dto.dueDate !== undefined,
          dto.dueDate || null,
          reassigned ? dto.assigneeId : null,
          dto.kpiAmount ?? null,
          dto.images === undefined ? null : JSON.stringify(this.cleanImages(dto.images)),
        ],
      );
      for (const [index, step] of newSteps.entries()) {
        await manager.query(`INSERT INTO task_steps (task_id, position, title, attachments) VALUES ($1, $2, $3, $4::jsonb)`, [
          id,
          task.steps.length + index + 1,
          step.title,
          JSON.stringify(step.files),
        ]);
      }
      for (const change of fileChanges) {
        await manager.query(`UPDATE task_steps SET attachments = $2::jsonb WHERE id = $1 AND task_id = $3`, [change.id, JSON.stringify(change.files), id]);
      }
      const title = dto.title?.trim() ?? task.title;
      if (reassigned) {
        await manager.query(
          `INSERT INTO user_notifications (user_id, kind, title, body, task_id) VALUES ($1, 'task_assigned', $2, $3, $4)`,
          [dto.assigneeId, `Yangi vazifa: ${title}`, `${task.steps.length + newTitles.length} ta bosqiç.`, id],
        );
        await manager.query(
          `INSERT INTO user_notifications (user_id, kind, title, body, task_id) VALUES ($1, 'task_revoked', $2, '', NULL)`,
          [task.assigneeId, `Vazifa boşqa xodimga ötkazildi: ${title}`],
        );
      } else if (actorId !== task.assigneeId) {
        await manager.query(
          `INSERT INTO user_notifications (user_id, kind, title, body, task_id) VALUES ($1, 'task_updated', $2, $3, $4)`,
          [task.assigneeId, `Vazifa yangilandi: ${title}`, newTitles.length ? `${newTitles.length} ta yangi bosqiç qöşildi.` : '', id],
        );
      }
    });
    if (dto.images !== undefined) {
      const kept = new Set(this.cleanImages(dto.images));
      await this.purgeUnusedImages(task.images.filter((url) => !kept.has(url)));
    }
    if (fileChanges.length) {
      const removed = fileChanges.flatMap((change) => {
        const kept = new Set(change.files.map((file) => file.url));
        return (ownSteps.get(change.id)?.files ?? []).map((file) => file.url).filter((url) => !kept.has(url));
      });
      await this.purgeUnusedImages(removed);
    }
    return present(await this.getRow(id));
  }

  /** Bosqichlar ketma-ket bajariladi: keyingisini faqat oldingisi bajarilgach belgilash mumkin. */
  async completeStep(taskId: number, stepId: number, user: { sub: number; role: string }) {
    const task = await this.getRow(taskId);
    if (task.assigneeId !== user.sub) throw new ForbiddenException('Faqat vazifa egasi bosqiçni belgilay oladi.');
    const next = task.steps.find((step) => !step.completedAt);
    if (!next) throw new BadRequestException('Vazifa allaqaçon bajarilgan.');
    if (next.id !== stepId) throw new BadRequestException('Bosqiçlar ketma-ket bajariladi.');

    await this.dataSource.transaction(async (manager) => {
      await manager.query(`UPDATE task_steps SET completed_at = now(), completed_by = $2 WHERE id = $1`, [
        stepId,
        user.sub,
      ]);
      await manager.query(`UPDATE tasks SET updated_at = now() WHERE id = $1`, [taskId]);
      const isLast = task.steps[task.steps.length - 1].id === stepId;
      if (isLast && task.kpiAmount > 0 && (KPI_ROLES as readonly string[]).includes(task.assigneeRole)) {
        await recordKpi(manager, { userId: task.assigneeId, ruleKey: 'task', amount: task.kpiAmount, refType: 'task', refId: taskId, label: task.title });
      }
      const [me] = await manager.query(`SELECT full_name FROM users WHERE id = $1`, [user.sub]);
      const [creator] = await manager.query(`SELECT created_by FROM tasks WHERE id = $1`, [taskId]);
      if (creator?.created_by && creator.created_by !== user.sub) {
        await manager.query(
          `INSERT INTO user_notifications (user_id, kind, title, body, task_id) VALUES ($1, $2, $3, $4, $5)`,
          [
            creator.created_by,
            isLast ? 'task_completed' : 'task_step_done',
            isLast ? `Vazifa bajarildi: ${task.title}` : `Bosqiç bajarildi: ${task.title}`,
            `${me?.full_name ?? 'Xodim'}: «${next.title}» (${next.position}/${task.steps.length}).`,
            taskId,
          ],
        );
      }
    });
    return present(await this.getRow(taskId));
  }

  async remove(id: number, actor: { sub: number; role: string }) {
    const task = await this.assertCanManage(id, actor);
    const result = await this.dataSource.query(`DELETE FROM tasks WHERE id = $1 RETURNING id`, [id]);
    if (!result.length) throw new NotFoundException('Vazifa topilmadi.');
    await this.purgeUnusedImages([...task.images, ...task.steps.flatMap((step) => (step.files ?? []).map((file) => file.url))]);
    return { deleted: true };
  }

  // ---- Bildirishnomalar (foydalanuvchining o'zi uchun)

  /** Muddati ertaga yoki o'tib ketgan tugallanmagan vazifalar uchun kuniga bir marta eslatma yozadi. */
  private async createDueReminders(userId: number) {
    await this.dataSource.query(
      `INSERT INTO user_notifications (user_id, kind, title, body, task_id)
       SELECT t.assignee_id, 'task_due',
         CASE WHEN t.due_date < CURRENT_DATE THEN 'Muddati o''tgan: ' ELSE 'Muddat yaqin: ' END || t.title,
         'Muddat: ' || to_char(t.due_date, 'YYYY-MM-DD'), t.id
       FROM tasks t
       WHERE t.assignee_id = $1 AND t.due_date IS NOT NULL AND t.due_date <= CURRENT_DATE + 1
         AND EXISTS (SELECT 1 FROM task_steps s WHERE s.task_id = t.id AND s.completed_at IS NULL)
         AND NOT EXISTS (
           SELECT 1 FROM user_notifications n
           WHERE n.user_id = t.assignee_id AND n.task_id = t.id AND n.kind = 'task_due'
             AND n.created_at::date = CURRENT_DATE)`,
      [userId],
    );
  }

  async notifications(userId: number, unreadOnly = false, limit = 50) {
    await this.createDueReminders(userId);
    const items = await this.dataSource.query(
      `SELECT id, kind, title, body, task_id AS "taskId", read_at AS "readAt", created_at AS "createdAt"
       FROM user_notifications WHERE user_id = $1 ${unreadOnly ? 'AND read_at IS NULL' : ''}
       ORDER BY created_at DESC, id DESC LIMIT $2`,
      [userId, Math.min(100, Math.max(1, limit))],
    );
    const [count] = await this.dataSource.query(
      `SELECT COUNT(*)::int AS n FROM user_notifications WHERE user_id = $1 AND read_at IS NULL`,
      [userId],
    );
    return { items, unread: count.n as number };
  }

  async markRead(userId: number, id: number) {
    await this.dataSource.query(
      `UPDATE user_notifications SET read_at = now() WHERE id = $1 AND user_id = $2 AND read_at IS NULL`,
      [id, userId],
    );
    return { ok: true };
  }

  async markAllRead(userId: number) {
    await this.dataSource.query(`UPDATE user_notifications SET read_at = now() WHERE user_id = $1 AND read_at IS NULL`, [
      userId,
    ]);
    return { ok: true };
  }
}
