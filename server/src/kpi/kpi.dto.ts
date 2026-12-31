import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsIn, IsInt, IsNumber, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';

/** KPI beriladigan rollar: tipografiya (publisher), planshet, talaba va superadmin hisobga olinmaydi. */
export const KPI_ROLES = ['manager', 'examiner', 'teacher', 'author', 'warehouse', 'branch', 'yurist', 'accountant', 'support_teacher', 'sales', 'hr', 'head_manager', 'project_manager', 'chief_accountant'] as const;

export const PERIOD_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;
const MAX_SUM = 500_000_000;

export class KpiLevelDto {
  @IsString() @MinLength(1) @MaxLength(20) label: string;
  @Type(() => Number) @IsInt() @Min(0) @Max(MAX_SUM) amount: number;
}

export class UpdateKpiRuleDto {
  @Type(() => Number) @IsInt() @Min(0) @Max(MAX_SUM) amount: number;
  @IsBoolean() active: boolean;
  /** Faqat plan qoidasi uchun: summa valyutasi, dollar kursi (so'm) va oy tugagach qolgan to'lovni hisoblash muddati (kun). */
  @IsOptional() @IsIn(['UZS', 'USD']) currency?: 'UZS' | 'USD';
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(1_000_000) usdRate?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(31) graceDays?: number;
  /** Faqat plan qoidasi uchun: reja kamida shu foiz yig'ilganda KPI beriladi (0 = chegara yo'q). */
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(100) minPercent?: number;
  /** Faqat "kelishildi" qoidasi uchun: summa chegirma foizi qadar kamayadi. */
  @IsOptional() @IsBoolean() discountScaled?: boolean;
  /** Faqat natija qoidalari uchun: daraja jadvali (bo'sh bo'lsa bitta umumiy summa). */
  @IsOptional() @IsArray() @ArrayMaxSize(15) @ValidateNested({ each: true }) @Type(() => KpiLevelDto) levels?: KpiLevelDto[];
}

/** KPI olib qo'yish (jarima): sabab majburiy, summa musbat son, tizim uni manfiy yozadi. */
export class PenalizeKpiDto {
  @Type(() => Number) @IsInt() @Min(1) userId: number;
  @Type(() => Number) @IsInt() @Min(1) @Max(MAX_SUM) amount: number;
  @IsString() @MinLength(3) @MaxLength(300) reason: string;
}


/** Menejerga saqlab qolish uchun KPI belgilash (0 — olib tashlash). */
export class AwardRetentionDto {
  @IsInt()
  @Min(1)
  userId!: number;

  @Matches(PERIOD_PATTERN, { message: 'Davr YYYY-OO körinişida bölsin.' })
  period!: string;

  @IsInt()
  @Min(0)
  @Max(1_000_000_000)
  amount!: number;
}

/** Saqlab qolish sozlamalari (Yoshulli): chegara %, bonus % va oy natijasi yopiladigan sana. */
export class RetentionConfigDto {
  @IsOptional() @IsNumber() @Min(1) @Max(100) threshold?: number;
  @IsOptional() @IsNumber() @Min(0) @Max(10) ratePct?: number;
  @IsOptional() @IsInt() @Min(1) @Max(28) settleDay?: number;
}
