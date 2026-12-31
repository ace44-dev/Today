import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';
import { DataSource } from 'typeorm';
import { UploadsService } from '../uploads/uploads.service.js';
import { cleanStepFiles, type StepFile } from './task-files.js';
import { purgeUnusedTaskFiles } from './task-file-purge.js';
import { MAX_KPI, MAX_TASK_IMAGES, TASK_IMAGE_URL, TaskStepDto } from './tasks.service.js';

/** Markazda tayyor vazifalar odatda 50 tagacha; zaxira bilan cheklov. */
const MAX_TEMPLATES = 300;

export class TaskTemplateDto {
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  title: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_TASK_IMAGES)
  @Matches(TASK_IMAGE_URL, { each: true, message: 'Rasm manzili noto‘g‘ri: avval rasmni yuklang.' })
  images?: string[];

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => TaskStepDto)
  steps: TaskStepDto[];

  /** Berilgan kundan necha kun ichida bajarilsin; bo'sh bo'lsa muddat qo'yilmaydi. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(365)
  dueDays?: number | null;

  /** Faqat superadmin qo'yadi. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_KPI)
  kpiAmount?: number;
}

export interface TaskTemplate {
  id: number;
  title: string;
  description: string;
  images: string[];
  steps: Array<{ title: string; files: StepFile[] }>;
  dueDays: number | null;
  kpiAmount: number;
  createdById: number | null;
  createdByName: string | null;
  updatedAt: string;
}

const SELECT = `
  SELECT t.id, t.title, t.description, t.images, t.steps, t.due_days AS "dueDays", t.kpi_amount AS "kpiAmount",
    t.created_by AS "createdById", u.full_name AS "createdByName", t.updated_at AS "updatedAt"
  FROM task_templates t LEFT JOIN users u ON u.id = t.created_by`;

/** Shablon bosqichlari: bo'sh nomlilar tashlanadi, fayllar tozalanadi. */
export function cleanTemplateSteps(steps: TaskStepDto[]): Array<{ title: string; files: StepFile[] }> {
  return steps.map((step) => ({ title: step.title.trim(), files: cleanStepFiles(step.files) })).filter((step) => step.title);
}

const fileUrls = (template: Pick<TaskTemplate, 'images' | 'steps'>) => [
  ...template.images,
  ...template.steps.flatMap((step) => step.files.map((file) => file.url)),
];

@Injectable()
export class TaskTemplatesService {
  constructor(private readonly dataSource: DataSource, private readonly uploads: UploadsService) {}

  list(): Promise<TaskTemplate[]> {
    return this.dataSource.query(`${SELECT} ORDER BY lower(t.title), t.id`);
  }

  private async get(id: number): Promise<TaskTemplate> {
    const [row] = await this.dataSource.query(`${SELECT} WHERE t.id = $1`, [id]);
    if (!row) throw new NotFoundException('Şablon topilmadi.');
    return row;
  }

  private values(dto: TaskTemplateDto) {
    const steps = cleanTemplateSteps(dto.steps);
    if (!steps.length) throw new BadRequestException('Kamida bitta bosqiç kiriting.');
    return {
      title: dto.title.trim(),
      description: (dto.description ?? '').trim(),
      images: [...new Set((dto.images ?? []).map((url) => url.trim()))],
      steps,
      dueDays: dto.dueDays ?? null,
    };
  }

  async create(dto: TaskTemplateDto, actor: { sub: number; role: string }) {
    if ((dto.kpiAmount ?? 0) > 0 && actor.role !== 'superadmin') throw new ForbiddenException('KPI summasini faqat superadmin belgilaydi.');
    const [{ n }] = await this.dataSource.query(`SELECT COUNT(*)::int AS n FROM task_templates`);
    if (n >= MAX_TEMPLATES) throw new BadRequestException(`Şablonlar soni ${MAX_TEMPLATES} tadan oşmasin.`);
    const v = this.values(dto);
    const [row] = await this.dataSource.query(
      `INSERT INTO task_templates (title, description, images, steps, due_days, kpi_amount, created_by)
       VALUES ($1, $2, $3::jsonb, $4::jsonb, $5, $6, $7) RETURNING id`,
      [v.title, v.description, JSON.stringify(v.images), JSON.stringify(v.steps), v.dueDays, dto.kpiAmount ?? 0, actor.sub],
    );
    return this.get(row.id);
  }

  async update(id: number, dto: TaskTemplateDto, actor: { sub: number; role: string }) {
    const old = await this.get(id);
    if (actor.role !== 'superadmin' && old.createdById !== actor.sub) throw new ForbiddenException('Faqat özingiz tuzgan şablonni özgartira olasiz.');
    const kpi = dto.kpiAmount ?? old.kpiAmount;
    if (kpi !== old.kpiAmount && actor.role !== 'superadmin') throw new ForbiddenException('KPI summasini faqat superadmin özgartiradi.');
    const v = this.values(dto);
    await this.dataSource.query(
      `UPDATE task_templates SET title = $2, description = $3, images = $4::jsonb, steps = $5::jsonb, due_days = $6, kpi_amount = $7, updated_at = now()
       WHERE id = $1`,
      [id, v.title, v.description, JSON.stringify(v.images), JSON.stringify(v.steps), v.dueDays, kpi],
    );
    const kept = new Set(fileUrls(v));
    await purgeUnusedTaskFiles(this.dataSource, this.uploads, fileUrls(old).filter((url) => !kept.has(url)));
    return this.get(id);
  }

  async remove(id: number, actor: { sub: number; role: string }) {
    const old = await this.get(id);
    if (actor.role !== 'superadmin' && old.createdById !== actor.sub) throw new ForbiddenException('Faqat özingiz tuzgan şablonni öçira olasiz.');
    await this.dataSource.query(`DELETE FROM task_templates WHERE id = $1`, [id]);
    await purgeUnusedTaskFiles(this.dataSource, this.uploads, fileUrls(old));
    return { deleted: true };
  }
}
