import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsObject, IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength, ValidateIf, ValidateNested } from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const trimAll = ({ value }: { value: unknown }) => (Array.isArray(value) ? value.map((v) => (typeof v === 'string' ? v.trim() : v)) : value);

const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

/** Varaq ichidagi bitta savol (muharrir butun ro'yxatni birdan saqlaydi). */
export class QuestionItemDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1)
  id?: number;

  @ValidateIf((o: QuestionItemDto) => o.level != null) @IsIn(LEVELS)
  level?: string | null;

  @Transform(trim) @IsString() @MinLength(3) @MaxLength(1000)
  text: string;

  /** variantli savol (standart), qisqa javobli yoki yozma */
  @IsOptional() @IsIn(['mcq', 'short', 'open'])
  kind?: 'mcq' | 'short' | 'open';

  /** Qisqa savolda qabul qilinadigan javoblar (`;` bilan), yozma savolda baholovchiga ko'rsatma. */
  @ValidateIf((o: QuestionItemDto) => o.answer != null && o.answer !== '') @Transform(trim) @IsString() @MaxLength(1000)
  answer?: string | null;

  @Transform(trimAll) @IsArray() @ArrayMaxSize(6) @IsString({ each: true }) @MinLength(1, { each: true }) @MaxLength(300, { each: true })
  options: string[];

  @Type(() => Number) @IsInt() @Min(0)
  correct: number;

  @ValidateIf((o: QuestionItemDto) => o.imageUrl != null && o.imageUrl !== '') @IsString() @MaxLength(500)
  imageUrl?: string | null;

  @ValidateIf((o: QuestionItemDto) => o.explanation != null && o.explanation !== '') @Transform(trim) @IsString() @MaxLength(500)
  explanation?: string | null;
}

export class ReplaceQuestionsDto {
  @IsArray() @ArrayMaxSize(300) @ValidateNested({ each: true }) @Type(() => QuestionItemDto)
  questions: QuestionItemDto[];
}

export class CreatePaperDto {
  @Type(() => Number) @IsInt() @Min(1)
  departmentId: number;

  @Transform(trim) @IsString() @MinLength(2, { message: 'Test nomini yozing' }) @MaxLength(160)
  title: string;

  /** Ishga qabul (sinov yakuni) yoki davriy test. */
  // Sinov testi varag'i yo'q (u yo'riqnoma darslaridan tuziladi): faqat oylik fan imtihoni.
  @IsOptional() @IsIn(['periodic'])
  purpose?: 'periodic';

  /** Faqat shu lavozimdagilarga; bo'sh bo'lsa bölimning hammasiga. */
  @ValidateIf((o: CreatePaperDto) => o.positionId != null) @Type(() => Number) @IsInt() @Min(1)
  positionId?: number | null;

  @IsOptional() @Transform(trim) @IsString() @MaxLength(1000)
  description?: string;

  @ValidateIf((o: CreatePaperDto) => o.durationMin != null) @Type(() => Number) @IsInt() @Min(1) @Max(240)
  durationMin?: number | null;

  @ValidateIf((o: CreatePaperDto) => o.passPercent != null) @Type(() => Number) @IsInt() @Min(1) @Max(100)
  passPercent?: number | null;

  @ValidateIf((o: CreatePaperDto) => o.questionCount != null) @Type(() => Number) @IsInt() @Min(1) @Max(100)
  questionCount?: number | null;
}

export class UpdatePaperDto {
  @IsOptional() @Transform(trim) @IsString() @MinLength(2) @MaxLength(160)
  title?: string;

  @IsOptional() @Transform(trim) @IsString() @MaxLength(1000)
  description?: string;

  @IsOptional() @IsIn(['draft', 'published', 'archived'])
  status?: 'draft' | 'published' | 'archived';

  // Sinov testi varag'i yo'q (u yo'riqnoma darslaridan tuziladi): faqat oylik fan imtihoni.
  @IsOptional() @IsIn(['periodic'])
  purpose?: 'periodic';

  @ValidateIf((o: UpdatePaperDto) => o.positionId != null) @Type(() => Number) @IsInt() @Min(1)
  positionId?: number | null;

  @ValidateIf((o: UpdatePaperDto) => o.durationMin != null) @Type(() => Number) @IsInt() @Min(1) @Max(240)
  durationMin?: number | null;

  @ValidateIf((o: UpdatePaperDto) => o.passPercent != null) @Type(() => Number) @IsInt() @Min(1) @Max(100)
  passPercent?: number | null;

  @ValidateIf((o: UpdatePaperDto) => o.questionCount != null) @Type(() => Number) @IsInt() @Min(1) @Max(100)
  questionCount?: number | null;
}

export class StartTestDto {
  @IsIn(['probation', 'periodic', 'assigned'])
  kind: 'probation' | 'periodic' | 'assigned';
}

/** Imtihon tayinlash: bitta varaq, bir yoki bir nechta xodim. */
export class AssignTestDto {
  @Type(() => Number) @IsInt() @Min(1)
  paperId: number;

  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(200) @Type(() => Number) @IsInt({ each: true }) @Min(1, { each: true })
  employeeIds: number[];
}

export class FinishTestDto {
  @IsArray() @ArrayMaxSize(100)
  answers: (number | string | null)[];
}

export class PracticeCheckDto {
  @Type(() => Number) @IsInt() @Min(1)
  qid: number;

  @IsString() @MaxLength(2000)
  answer: string;
}

export class GradeItemDto {
  @Type(() => Number) @IsInt() @Min(0) @Max(99)
  index: number;

  @Type(() => Number) @IsIn([0, 0.5, 1])
  score: number;

  @IsOptional() @Transform(trim) @IsString() @MaxLength(500)
  comment?: string;
}

/** Yozma javoblarni baholash: har yozma savol uchun ball (0, 0.5 yoki 1). */
export class GradeTestDto {
  @IsArray() @ArrayMaxSize(100) @ValidateNested({ each: true }) @Type(() => GradeItemDto)
  grades: GradeItemDto[];
}

export class AssignExamDto {
  @IsInt() @Min(1) paperId!: number;
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(200) @IsInt({ each: true }) employeeIds!: number[];
}

/** Imtihon kimlarga: guruh bo'yicha (tanlangan xodimlar o'rniga). */
export class ExamTargetDto {
  @IsIn(['subject', 'department', 'probation', 'all']) kind!: 'subject' | 'department' | 'probation' | 'all';
  @IsOptional() @IsInt() @Min(1) departmentId?: number;
}

/** Imtihon vaqti va joyi (Toshkent vaqti). */
export class ExamScheduleDto {
  @IsString() @MaxLength(10) date!: string;
  @IsString() @MaxLength(5) from!: string;
  @IsString() @MaxLength(5) to!: string;
  @IsIn(['online', 'offline']) mode!: 'online' | 'offline';
  @IsOptional() @IsInt() @Min(1) filialId?: number | null;
  @IsOptional() @Transform(trim) @IsString() @MaxLength(40) room?: string | null;
}

export class AssignRandomExamDto {
  @IsString() @MinLength(1) @MaxLength(100) subject!: string;
  // Guruh tanlansa bo'sh bo'lishi mumkin.
  @IsArray() @ArrayMaxSize(500) @IsInt({ each: true }) employeeIds!: number[];
  @IsOptional() @ValidateNested() @Type(() => ExamTargetDto) target?: ExamTargetDto;
  @IsOptional() @ValidateNested() @Type(() => ExamScheduleDto) schedule?: ExamScheduleDto;
}

export class SubmitExamDto {
  @IsObject() answers!: Record<string, number | string>;
}

export class GradeExamDto {
  @IsObject() scores!: Record<string, number>;
}


/** Yo'riqnoma imtihoni rejasidagi bitta mavzu (dars) va undan olinadigan savol soni. */
export class GuidePlanItemDto {
  @IsInt() @Min(1) lessonId!: number;
  @IsInt() @Min(1) @Max(200) count!: number;
}

/** Yo'riqnoma imtihoni: mavzular, kimga (lavozim yoki tanlangan xodimlar), vaqt va joy, o'tish foizi. */
export class CreateGuideExamDto {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(100) @ValidateNested({ each: true }) @Type(() => GuidePlanItemDto) plan!: GuidePlanItemDto[];
  @IsArray() @ArrayMaxSize(100) @IsInt({ each: true }) positionIds!: number[];
  @IsArray() @ArrayMaxSize(500) @IsInt({ each: true }) employeeIds!: number[];
  @ValidateNested() @Type(() => ExamScheduleDto) schedule!: ExamScheduleDto;
  @IsInt() @Min(1) @Max(100) passPercent!: number;
  @IsInt() @Min(1) @Max(600) durationMin!: number;
}
