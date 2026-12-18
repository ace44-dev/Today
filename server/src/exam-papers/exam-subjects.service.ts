import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Type } from 'class-transformer';
import { IsBoolean, IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { DataSource } from 'typeorm';
import { SUBJECT_KINDS, cleanSubjectName, isSubjectKind, subjectSlug, type SubjectKind } from './exam-subjects.js';

export type ExamSubject = { id: number; name: string; slug: string; kind: SubjectKind; sort: number; isActive: boolean };

export class CreateExamSubjectDto {
  @IsString() @MinLength(2) @MaxLength(100)
  name!: string;

  /** Berilmasa `any`: hamma umumiy formatlar ochiq. */
  @IsOptional() @IsIn(SUBJECT_KINDS as unknown as string[])
  kind?: SubjectKind;
}

/** Nomi o'zgarmaydi: u varaqlar, savollar va kurslarda matn sifatida saqlangan. */
export class UpdateExamSubjectDto {
  @IsOptional() @IsIn(SUBJECT_KINDS as unknown as string[])
  kind?: SubjectKind;

  @IsOptional() @Type(() => Boolean) @IsBoolean()
  isActive?: boolean;
}

const TTL_MS = 20_000;
const SELECT = `SELECT id, name, slug, kind, sort, is_active AS "isActive" FROM exam_subjects ORDER BY sort, id`;

/** Imtihon fanlari ro'yxati (bazada, dinamik). Qisqa muddat keshlanadi, o'zgarganda tozalanadi. */
@Injectable()
export class ExamSubjectsService {
  private cache: { at: number; rows: ExamSubject[] } | null = null;

  constructor(private readonly dataSource: DataSource) {}

  /** `all` bo'lmasa, faqat faol fanlar. */
  async list(all = false): Promise<ExamSubject[]> {
    if (!this.cache || Date.now() - this.cache.at > TTL_MS) {
      this.cache = { at: Date.now(), rows: await this.dataSource.query(SELECT) };
    }
    return all ? this.cache.rows : this.cache.rows.filter((row) => row.isActive);
  }

  /** Nom registr va bo'shliqdan qat'i nazar topiladi (nofaol fan ham: eski varaqlarni tahrirlash uchun). */
  async find(name: string): Promise<ExamSubject | undefined> {
    const clean = cleanSubjectName(name).toLowerCase();
    return (await this.list(true)).find((row) => row.name.toLowerCase() === clean);
  }

  /** Ro'yxatdagi nomni qaytaradi, topilmasa matnni o'zini. */
  async canonical(value: string): Promise<string> {
    return (await this.find(value))?.name ?? cleanSubjectName(value);
  }

  async create(dto: CreateExamSubjectDto): Promise<ExamSubject> {
    const name = cleanSubjectName(dto.name);
    if (name.length < 2) throw new BadRequestException('Fan nomini kiriting.');
    const kind = dto.kind ?? 'any';
    if (!isSubjectKind(kind)) throw new BadRequestException('Fan turi notöğri.');
    if (await this.find(name)) throw new ConflictException('Bu fan avvaldan bor.');
    const taken = new Set((await this.list(true)).map((row) => row.slug));
    const base = subjectSlug(name);
    let slug = base;
    for (let n = 2; taken.has(slug); n += 1) slug = `${base}-${n}`;
    const [{ next }] = await this.dataSource.query(`SELECT COALESCE(MAX(sort), 0) + 10 AS next FROM exam_subjects`);
    const rows: ExamSubject[] = await this.dataSource.query(
      `INSERT INTO exam_subjects (name, slug, kind, sort) VALUES ($1, $2, $3, $4)
       RETURNING id, name, slug, kind, sort, is_active AS "isActive"`,
      [name, slug, kind, next],
    );
    this.cache = null;
    return rows[0];
  }

  async update(id: number, dto: UpdateExamSubjectDto): Promise<ExamSubject> {
    const rows: ExamSubject[] = await this.dataSource.query(
      `UPDATE exam_subjects SET kind = COALESCE($2, kind), is_active = COALESCE($3, is_active) WHERE id = $1
       RETURNING id, name, slug, kind, sort, is_active AS "isActive"`,
      [id, dto.kind ?? null, dto.isActive ?? null],
    );
    if (!rows.length) throw new NotFoundException('Fan topilmadi.');
    this.cache = null;
    return rows[0];
  }

  /** Faqat varaq va savoli yo'q fan o'chadi; aks holda faolsizlantirish kerak. */
  async remove(id: number): Promise<{ ok: true }> {
    const [subject] = await this.dataSource.query(`SELECT name FROM exam_subjects WHERE id = $1`, [id]);
    if (!subject) throw new NotFoundException('Fan topilmadi.');
    const [used] = await this.dataSource.query(
      `SELECT (SELECT COUNT(*) FROM exam_papers WHERE subject = $1)::int AS papers,
              (SELECT COUNT(*) FROM exam_questions WHERE subject = $1)::int AS questions,
              (SELECT COUNT(*) FROM course_catalog WHERE $1 = ANY(exam_subjects))::int AS courses`,
      [subject.name],
    );
    if (used.papers || used.questions || used.courses) {
      throw new ConflictException(`“${subject.name}” fanida varaq (${used.papers}), savol (${used.questions}) yoki kurs (${used.courses}) bor: o'chirish o'rniga faolsizlantiring.`);
    }
    await this.dataSource.query(`DELETE FROM exam_subjects WHERE id = $1`, [id]);
    this.cache = null;
    return { ok: true };
  }
}
