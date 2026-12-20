import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';
import { DataSource } from 'typeorm';
import type { CourseDef } from '../students/courses.js';

export const COURSE_GROUP_KEYS = ['english', 'sat', 'languages', 'school', 'kids', 'president', 'other'] as const;
export type CourseGroupKey = (typeof COURSE_GROUP_KEYS)[number];

export class CreateCourseDto {
  @IsString() @MinLength(2) @MaxLength(150) name: string;
  @IsIn(COURSE_GROUP_KEYS) groupKey: CourseGroupKey;
  @IsOptional() @IsString() @MaxLength(40) duration?: string;
  /** Imtihon savol bankidagi fan nomlari (kurs tanlanganda abituriyent shu fanlardan test topshiradi). */
  @IsOptional() @IsArray() @ArrayMaxSize(6) @IsString({ each: true }) @MaxLength(100, { each: true }) examSubjects?: string[];
  /** true bo'lsa, shu kursni tanlagan abituriyentga Listening/Reading/Writing testi beriladi. */
  @IsOptional() @IsBoolean() skillsExam?: boolean;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(100_000_000) monthlyPrice?: number;
}

export class UpdateCourseDto {
  @IsOptional() @IsIn(COURSE_GROUP_KEYS) groupKey?: CourseGroupKey;
  @IsOptional() @IsString() @MaxLength(40) duration?: string;
  @IsOptional() @IsArray() @ArrayMaxSize(6) @IsString({ each: true }) @MaxLength(100, { each: true }) examSubjects?: string[];
  @IsOptional() @IsBoolean() skillsExam?: boolean;
  @IsOptional() @IsBoolean() isActive?: boolean;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(100_000_000) monthlyPrice?: number;
}

const SELECT = `
  SELECT c.id, c.name, c.group_key AS "groupKey", c.duration, c.exam_subjects AS "examSubjects", c.skills_exam AS "skillsExam",
         c.is_active AS "isActive", COALESCE(p.monthly_price, 0)::float8 AS "monthlyPrice",
         (SELECT count(*)::int FROM student_intakes i WHERE c.name = ANY(i.courses)) AS "studentCount"
  FROM course_catalog c LEFT JOIN course_prices p ON p.course_name = c.name`;

/** Qabul anketasida tanlanadigan kurslar katalogi (baza). Nom o'zgarmaydi: anketalar nom bo'yicha bog'langan. */
@Injectable()
export class CourseCatalogService {
  constructor(private readonly dataSource: DataSource) {}

  /** Superadmin uchun hammasi, boshqalar uchun faqat faol kurslar. */
  list(includeInactive: boolean) {
    return this.dataSource.query(`${SELECT} ${includeInactive ? '' : 'WHERE c.is_active'} ORDER BY c.sort, c.id`);
  }

  /** Imtihon fanlari va test turini hisoblash uchun (nom, fanlar, skill testi). */
  async defs(): Promise<(CourseDef & { skills: boolean })[]> {
    const rows: { name: string; examSubjects: string[]; skillsExam: boolean }[] = await this.dataSource.query(
      `SELECT name, exam_subjects AS "examSubjects", skills_exam AS "skillsExam" FROM course_catalog ORDER BY sort, id`,
    );
    return rows.map((row) => ({ name: row.name, subjects: row.examSubjects, skills: row.skillsExam }));
  }

  /** Anketadagi kurs nomlari katalogda bormi (noma'lum nom 400). */
  async assertKnown(names: string[]) {
    if (!names.length) return;
    const rows: { name: string }[] = await this.dataSource.query(`SELECT name FROM course_catalog WHERE name = ANY($1::text[])`, [names]);
    const known = new Set(rows.map((row) => row.name));
    const unknown = names.find((name) => !known.has(name));
    if (unknown) throw new BadRequestException(`Noma’lum kurs: ${unknown}`);
  }

  async create(dto: CreateCourseDto) {
    const name = dto.name.trim();
    if (name.length < 2) throw new BadRequestException('Kurs nomi kamida 2 ta belgi bölişi kerak.');
    const [dup] = await this.dataSource.query(`SELECT 1 FROM course_catalog WHERE lower(name) = lower($1)`, [name]);
    if (dup) throw new ConflictException('Bu nomli kurs mavjud.');
    const id = await this.dataSource.transaction(async (manager) => {
      const [{ next }] = await manager.query(`SELECT COALESCE(MAX(sort), 0) + 10 AS next FROM course_catalog WHERE group_key = $1`, [dto.groupKey]);
      const [row] = await manager.query(
        `INSERT INTO course_catalog (name, group_key, duration, exam_subjects, skills_exam, sort)
         VALUES ($1, $2, $3, $4::text[], $5, $6) RETURNING id`,
        [name, dto.groupKey, dto.duration?.trim() ?? '', this.cleanSubjects(dto.examSubjects), dto.skillsExam ?? false, next],
      );
      if (dto.monthlyPrice !== undefined) await this.savePrice(manager, name, dto.monthlyPrice);
      return row.id as number;
    });
    return this.get(id);
  }

  async update(id: number, dto: UpdateCourseDto) {
    const current = await this.get(id);
    await this.dataSource.transaction(async (manager) => {
      await manager.query(
        `UPDATE course_catalog SET group_key = $2, duration = $3, exam_subjects = $4::text[], skills_exam = $5, is_active = $6 WHERE id = $1`,
        [
          id,
          dto.groupKey ?? current.groupKey,
          dto.duration !== undefined ? dto.duration.trim() : current.duration,
          dto.examSubjects !== undefined ? this.cleanSubjects(dto.examSubjects) : current.examSubjects,
          dto.skillsExam ?? current.skillsExam,
          dto.isActive ?? current.isActive,
        ],
      );
      if (dto.monthlyPrice !== undefined) await this.savePrice(manager, current.name, dto.monthlyPrice);
    });
    return this.get(id);
  }

  /** Anketalarda ishlatilgan kursni o'chirib bo'lmaydi (faolsizlantiriladi). */
  async remove(id: number) {
    const current = await this.get(id);
    if (current.studentCount > 0) {
      throw new ConflictException(`Bu kurs ${current.studentCount} ta anketada tanlangan. Öçirmang, faolsizlantiring.`);
    }
    await this.dataSource.transaction(async (manager) => {
      await manager.query(`DELETE FROM course_catalog WHERE id = $1`, [id]);
      await manager.query(`DELETE FROM course_prices WHERE course_name = $1`, [current.name]);
    });
    return { ok: true };
  }

  private cleanSubjects(list?: string[]): string[] {
    return [...new Set((list ?? []).map((subject) => subject.trim()).filter(Boolean))];
  }

  private savePrice(manager: DataSource['manager'], name: string, price: number) {
    return manager.query(
      `INSERT INTO course_prices (course_name, monthly_price) VALUES ($1, $2)
       ON CONFLICT (course_name) DO UPDATE SET monthly_price = EXCLUDED.monthly_price, updated_at = now()`,
      [name, price],
    );
  }

  private async get(id: number) {
    const [row] = await this.dataSource.query(`${SELECT} WHERE c.id = $1`, [id]);
    if (!row) throw new NotFoundException('Kurs topilmadi.');
    return row;
  }
}
