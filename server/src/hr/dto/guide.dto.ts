import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength, ValidateIf } from 'class-validator';
import { GUIDE_AUDIENCES, type GuideAudience } from '../hr-guide-logic.js';

const emptyToNull = ({ value }: { value: unknown }) => (typeof value === 'string' && value.trim() === '' ? null : value);

/** Yo'riqnoma: sarlavha majburiy; video, matn, PDF yoki test, kamida bittasi bo'lishi xizmatda tekshiriladi. */
export class GuideDto {
  @IsString() @MinLength(2) @MaxLength(160) title: string;

  @IsOptional() @Transform(emptyToNull) @ValidateIf((_o, v) => v !== null) @IsString() @MaxLength(600)
  description?: string | null;

  @IsOptional() @Transform(emptyToNull) @ValidateIf((_o, v) => v !== null) @IsString() @MaxLength(20000)
  body?: string | null;

  @IsOptional() @Transform(emptyToNull) @ValidateIf((_o, v) => v !== null) @IsString() @MaxLength(500)
  videoUrl?: string | null;

  @IsOptional() @Transform(emptyToNull) @ValidateIf((_o, v) => v !== null) @IsString() @MaxLength(500)
  fileUrl?: string | null;

  @IsIn(GUIDE_AUDIENCES) audience: GuideAudience;

  @IsOptional() @Transform(emptyToNull) @ValidateIf((_o, v) => v !== null) @Type(() => Number) @IsInt() @Min(1)
  departmentId?: number | null;

  @IsOptional() @Transform(emptyToNull) @ValidateIf((_o, v) => v !== null) @Type(() => Number) @IsInt() @Min(1)
  positionId?: number | null;

  @IsOptional() @Transform(emptyToNull) @ValidateIf((_o, v) => v !== null) @Type(() => Number) @IsInt() @Min(1)
  testPaperId?: number | null;

  @IsBoolean() published: boolean;

  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(10000) sort?: number;
}
