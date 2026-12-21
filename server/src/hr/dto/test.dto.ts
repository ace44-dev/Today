import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength, ValidateIf, ValidateNested } from 'class-validator';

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

  @Transform(trimAll) @IsArray() @ArrayMinSize(2) @ArrayMaxSize(6) @IsString({ each: true }) @MinLength(1, { each: true }) @MaxLength(300, { each: true })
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

  @ValidateIf((o: UpdatePaperDto) => o.durationMin != null) @Type(() => Number) @IsInt() @Min(1) @Max(240)
  durationMin?: number | null;

  @ValidateIf((o: UpdatePaperDto) => o.passPercent != null) @Type(() => Number) @IsInt() @Min(1) @Max(100)
  passPercent?: number | null;

  @ValidateIf((o: UpdatePaperDto) => o.questionCount != null) @Type(() => Number) @IsInt() @Min(1) @Max(100)
  questionCount?: number | null;
}

export class StartTestDto {
  @IsIn(['probation', 'periodic'])
  kind: 'probation' | 'periodic';
}

export class FinishTestDto {
  @IsArray() @ArrayMaxSize(100)
  answers: (number | null)[];
}
