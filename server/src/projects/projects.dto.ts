import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsIn, IsInt, IsISO8601, IsNumber, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';

export const PROJECT_KINDS = ['2+6', 'uzedu', 'voucher', 'other'] as const;

export class ProjectDto {
  @IsString() @MinLength(2) @MaxLength(80) name: string;
  @IsIn(PROJECT_KINDS) kind: (typeof PROJECT_KINDS)[number];
  @IsInt() @Min(0) @Max(12) selfMonths: number;
  @IsInt() @Min(1) @Max(24) stateMonths: number;
  @IsNumber() @Min(0) stateMonthlyDefault: number;
  @IsNumber() @Min(0) @Max(50) deductionPct: number;
  @IsNumber() @Min(0) @Max(90) teacherPct: number;
  @IsNumber() @Min(0) @Max(100) minAttendancePct: number;
  @IsOptional() @IsBoolean() isActive?: boolean;
}

export class ProjectStudentDto {
  @IsInt() @Min(1) projectId: number;
  @IsString() @MinLength(3) @MaxLength(160) fullName: string;
  @IsOptional() @IsString() @MaxLength(30) phone?: string;
  @IsOptional() @IsISO8601({ strict: true }) birthDate?: string;
  @IsOptional() @IsString() @MaxLength(80) subject?: string;
  @IsOptional() @IsInt() @Min(1) teacherUserId?: number | null;
  @IsISO8601({ strict: true }) startDate: string;
  @IsNumber() @Min(1000) coursePrice: number;
  @IsNumber() @Min(0) stateMonthly: number;
  @IsOptional() @IsString() @MaxLength(300) note?: string;
  /** Markazda oddiy kursda o'qiyotgan o'quvchini o'tkazish: o'quvchi va uning guruhi. */
  @IsOptional() @IsUUID() studentId?: string;
  @IsOptional() @IsInt() @Min(1) groupId?: number;
}

export class UpdateProjectStudentDto {
  @IsOptional() @IsString() @MinLength(3) @MaxLength(160) fullName?: string;
  @IsOptional() @IsString() @MaxLength(30) phone?: string;
  @IsOptional() @IsISO8601({ strict: true }) birthDate?: string | null;
  @IsOptional() @IsString() @MaxLength(80) subject?: string;
  @IsOptional() @IsInt() @Min(1) teacherUserId?: number | null;
  @IsOptional() @IsNumber() @Min(1000) coursePrice?: number;
  @IsOptional() @IsNumber() @Min(0) stateMonthly?: number;
  @IsOptional() @IsString() @MaxLength(300) note?: string;
  /** Loyiha boshlanish sanasi; markazdagi guruhdan o'tgan bo'lsa guruhdagi o'tish kuni ham o'zgaradi. */
  @IsOptional() @IsISO8601({ strict: true }) startDate?: string;
}

export class LeaveDto {
  @IsISO8601({ strict: true }) date: string;
  @IsString() @MinLength(3) @MaxLength(300) note: string;
  /** Markazdagi o'quvchi loyihadan chiqib o'z guruhida oddiy kursda davom etadi: shu kundan oddiy to'lov qayta hisoblanadi. */
  @IsOptional() @IsBoolean() continueRegular?: boolean;
}

class MarkDto {
  @IsInt() @Min(1) studentId: number;
  @IsBoolean() present: boolean;
}
export class AttendanceDto {
  @IsISO8601({ strict: true }) day: string;
  @IsArray() @ArrayMaxSize(500) @ValidateNested({ each: true }) @Type(() => MarkDto) marks: MarkDto[];
}

export class ProjectPaymentDto {
  @IsInt() @Min(1) studentId: number;
  @IsIn(['self', 'diff', 'state']) kind: 'self' | 'diff' | 'state';
  @IsOptional() @IsInt() @Min(1) periodNo?: number | null;
  @IsIn(['bank', 'cash']) method: 'bank' | 'cash';
  @IsNumber() @Min(1) amount: number;
  @IsISO8601({ strict: true }) paidOn: string;
  @IsOptional() @IsString() @MaxLength(300) note?: string;
}

export class VoidDto { @IsString() @MinLength(3) @MaxLength(300) reason: string }

export class PayoutDto {
  @IsInt() @Min(1) teacherUserId: number;
  @Matches(/^\d{4}-(0[1-9]|1[0-2])$/) period: string;
  @IsNumber() @Min(1) amount: number;
}
