import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min } from 'class-validator';

const DATE = /^\d{4}-\d{2}-\d{2}$/;
export const PERIOD = /^\d{4}-(0[1-9]|1[0-2])$/;

export class AssignMakeupDto {
  @Type(() => Number) @IsInt() @Min(1) supportTeacherId: number;
  @IsOptional() @Matches(DATE, { message: 'Sana YYYY-MM-DD ko‘rinishida bo‘lsin.' }) scheduledDate?: string;
}

export class TakeMakeupDto {
  @IsOptional() @Matches(DATE, { message: 'Sana YYYY-MM-DD ko‘rinishida bo‘lsin.' }) scheduledDate?: string;
}

export class CompleteMakeupDto {
  @IsString() @MaxLength(240) topic: string;
  @IsString() @MaxLength(1000) note: string;
}

export class UpdateMakeupSettingsDto {
  @Type(() => Number) @IsInt() @Min(0) @Max(100_000_000) teacherRate: number;
  @Type(() => Number) @IsInt() @Min(0) @Max(100_000_000) supportRate: number;
  @Matches(DATE, { message: 'Sana YYYY-MM-DD ko‘rinishida bo‘lsin.' }) makeupFrom: string;
}
