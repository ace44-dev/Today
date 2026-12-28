import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize, IsArray, IsBoolean, IsDateString, IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength, ValidateIf,
} from 'class-validator';
import { COURSE_KINDS, type CourseKind } from '../hr-course-logic.js';
import { GUIDE_AUDIENCES, type GuideAudience } from '../hr-guide-logic.js';

const emptyToNull = ({ value }: { value: unknown }) => (typeof value === 'string' && value.trim() === '' ? null : value);

/** Yo'riqnoma bo'limi: kimniki (lavozim yoki hamma xodim), xodim holati, qo'shimcha lavozimlar. */
export class GuideDto {
  /** Faqat "hamma xodim uchun" bo'limda yoziladi; lavozim bo'limining nomi lavozimdan olinadi. */
  @IsOptional() @IsString() @MaxLength(160) title?: string;

  @IsOptional() @Transform(emptyToNull) @ValidateIf((_o, v) => v !== null) @IsString() @MaxLength(600)
  description?: string | null;

  @IsOptional() @Transform(emptyToNull) @ValidateIf((_o, v) => v !== null) @IsString() @MaxLength(500)
  coverUrl?: string | null;

  @IsIn(COURSE_KINDS) kind: CourseKind;

  @IsIn(GUIDE_AUDIENCES) audience: GuideAudience;

  /** Hamma xodim uchun (masalan "Birinchi kun"). */
  @IsOptional() @IsBoolean() forAll?: boolean;

  /** Kimning yo'riqnomasi: shu lavozimdagi xodim bo'limni ko'radi. */
  @IsOptional() @Transform(emptyToNull) @ValidateIf((_o, v) => v !== null) @Type(() => Number) @IsInt() positionId?: number | null;

  /** Shu lavozim qo'shimcha o'qiydigan boshqa lavozimlar (masalan menejerga Moliyachi). */
  @IsOptional() @IsArray() @ArrayMaxSize(200) @IsInt({ each: true }) includePositionIds?: number[];

  @IsBoolean() published: boolean;

  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(10000) sort?: number;

  @IsOptional() @Transform(emptyToNull) @ValidateIf((_o, v) => v !== null) @Type(() => Number) @IsInt() @Min(1) @Max(100)
  passPercent?: number | null;

  @IsOptional() @Transform(emptyToNull) @ValidateIf((_o, v) => v !== null) @Type(() => Number) @IsInt() @Min(1) @Max(200)
  examQuestionCount?: number | null;

  @IsOptional() @Transform(emptyToNull) @ValidateIf((_o, v) => v !== null) @Type(() => Number) @IsInt() @Min(1) @Max(240)
  examDurationMin?: number | null;

  /** [{ text, options: string[], correct }] — xizmatda tekshiriladi. */
  @IsOptional() @IsArray() @ArrayMaxSize(200) examQuestions?: unknown[];
}

/** Dars: nomi majburiy; video (YouTube yoki yuklangan), tavsif, PDF/rasm fayllar, dars testi. */
export class LessonDto {
  @IsString() @MinLength(2) @MaxLength(160) title: string;

  @IsOptional() @Transform(emptyToNull) @ValidateIf((_o, v) => v !== null) @IsString() @MaxLength(20000)
  description?: string | null;

  @IsOptional() @Transform(emptyToNull) @ValidateIf((_o, v) => v !== null) @IsString() @MaxLength(500)
  videoUrl?: string | null;

  @IsOptional() @IsArray() @ArrayMaxSize(10) files?: unknown[];

  @IsOptional() @IsArray() @ArrayMaxSize(50) quiz?: unknown[];
}

export class LessonOrderDto {
  @IsArray() @ArrayMaxSize(200) @IsInt({ each: true }) ids: number[];
}

/** Yakuniy imtihon kuni: e'lon necha kun oldin; qatnashchilar berilmasa kurs kimga bo'lsa hammasi. */
export class ScheduleExamDto {
  @IsDateString({ strict: true }) examDate: string;

  @Type(() => Number) @IsInt() @Min(0) @Max(30) notifyDays: number;

  @IsOptional() @Transform(emptyToNull) @ValidateIf((_o, v) => v !== null) @IsString() @MaxLength(300)
  note?: string | null;

  @IsOptional() @IsArray() @ArrayMaxSize(1000) @IsInt({ each: true }) employeeIds?: number[];
}

export class QuizAnswersDto {
  @IsArray() @ArrayMaxSize(200) @IsInt({ each: true }) answers: number[];
}

