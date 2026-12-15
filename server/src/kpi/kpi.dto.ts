import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';

/** KPI beriladigan rollar: tipografiya (publisher), planshet, talaba va superadmin hisobga olinmaydi. */
export const KPI_ROLES = ['manager', 'examiner', 'teacher', 'author', 'warehouse', 'branch', 'yurist', 'accountant', 'support_teacher'] as const;
export const KPI_RATINGS = ['good', 'average', 'bad'] as const;
export type KpiRating = (typeof KPI_RATINGS)[number];

export const PERIOD_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;
const MAX_SUM = 500_000_000;

export class UpdateKpiSettingsDto {
  @Type(() => Number) @IsInt() @Min(0) @Max(MAX_SUM) goodAmount: number;
  @Type(() => Number) @IsInt() @Min(0) @Max(MAX_SUM) averageAmount: number;
  @Type(() => Number) @IsInt() @Min(0) @Max(MAX_SUM) badAmount: number;
  @IsString() @MaxLength(3000) duties: string;
}

export class SetKpiRatingDto {
  @Type(() => Number) @IsInt() @Min(1) userId: number;
  @Matches(PERIOD_PATTERN, { message: 'Davr YYYY-OO ko‘rinishida bo‘lsin.' }) period: string;
  @IsIn(KPI_RATINGS) rating: KpiRating;
  /** Shu oy uchun KPI summasi (so'm); odatda rol sozlamasidagi summa, superadmin o'zgartira oladi. */
  @Type(() => Number) @IsInt() @Min(0) @Max(MAX_SUM) amount: number;
  @IsString() @MaxLength(1000) note: string;
}

export class SetSalaryDto {
  @Type(() => Number) @IsInt() @Min(1) userId: number;
  @Matches(PERIOD_PATTERN, { message: 'Davr YYYY-OO ko‘rinishida bo‘lsin.' }) period: string;
  @Type(() => Number) @IsInt() @Min(0) @Max(MAX_SUM) baseSalary: number;
}

export class KpiLevelDto {
  @IsString() @MinLength(1) @MaxLength(20) label: string;
  @Type(() => Number) @IsInt() @Min(0) @Max(MAX_SUM) amount: number;
}

export class UpdateKpiRuleDto {
  @Type(() => Number) @IsInt() @Min(0) @Max(MAX_SUM) amount: number;
  @IsBoolean() active: boolean;
  /** Faqat natija qoidalari uchun: daraja jadvali (bo'sh bo'lsa bitta umumiy summa). */
  @IsOptional() @IsArray() @ArrayMaxSize(15) @ValidateNested({ each: true }) @Type(() => KpiLevelDto) levels?: KpiLevelDto[];
  /** Faqat qo'lda yaratilgan qoidalar nomini o'zgartirish mumkin. */
  @IsOptional() @IsString() @MinLength(3) @MaxLength(120) label?: string;
}

export class CreateKpiRuleDto {
  @IsIn(KPI_ROLES) role: string;
  @IsString() @MinLength(3) @MaxLength(120) label: string;
  @IsOptional() @IsString() @MaxLength(300) hint?: string;
  @Type(() => Number) @IsInt() @Min(1) @Max(MAX_SUM) amount: number;
}

export class AwardKpiDto {
  @Type(() => Number) @IsInt() @Min(1) userId: number;
  @IsString() @MinLength(1) @MaxLength(40) ruleKey: string;
  @IsOptional() @IsString() @MaxLength(300) note?: string;
}
