import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsIn, IsInt, IsOptional, IsString, MaxLength, Min, MinLength, ValidateIf } from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const trimAll = ({ value }: { value: unknown }) => (Array.isArray(value) ? value.map((v) => (typeof v === 'string' ? v.trim() : v)) : value);

export class UpsertQuestionDto {
  @Type(() => Number) @IsInt() @Min(1)
  departmentId: number;

  @ValidateIf((o: UpsertQuestionDto) => o.level != null)
  @IsIn(['A1', 'A2', 'B1', 'B2', 'C1', 'C2'])
  level?: string | null;

  @Transform(trim) @IsString() @MinLength(3) @MaxLength(1000)
  text: string;

  @Transform(trimAll) @IsArray() @ArrayMinSize(2) @ArrayMaxSize(6) @IsString({ each: true }) @MinLength(1, { each: true }) @MaxLength(300, { each: true })
  options: string[];

  @Type(() => Number) @IsInt() @Min(0)
  correct: number;

  @IsOptional() @IsBoolean()
  isActive?: boolean;
}

export class StartTestDto {
  @IsIn(['probation', 'periodic'])
  kind: 'probation' | 'periodic';
}

export class FinishTestDto {
  @IsArray() @ArrayMaxSize(100)
  answers: (number | null)[];
}
