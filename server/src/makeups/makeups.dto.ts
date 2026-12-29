import { Type } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min } from 'class-validator';

const DATE = /^\d{4}-\d{2}-\d{2}$/;
export const PERIOD = /^\d{4}-(0[1-9]|1[0-2])$/;

/** Support darsi qachon va qayerda: kun, soat, kabina yoki onlayn havola. */
export class ScheduleMakeupDto {
  @IsOptional() @Matches(DATE, { message: 'Sana YYYY-MM-DD körinişida bölsin.' }) scheduledDate?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(23) scheduledHour?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) roomId?: number;
  @IsOptional() @IsBoolean() online?: boolean;
  @IsOptional() @IsString() @MaxLength(300) @Matches(/^https:\/\//, { message: 'Havola https:// bilan boşlansin.' }) meetLink?: string;
}

export class AssignMakeupDto extends ScheduleMakeupDto {
  @Type(() => Number) @IsInt() @Min(1) supportTeacherId: number;
}

export class TakeMakeupDto extends ScheduleMakeupDto {}

export class ConfirmMakeupDto {
  @IsIn(['yes', 'no']) answer: 'yes' | 'no';
}

export class CompleteMakeupDto {
  @IsString() @MaxLength(240) topic: string;
  @IsString() @MaxLength(1000) note: string;
}

export class RetakeDoneDto {
  @IsOptional() @IsString() @MaxLength(1000) note?: string;
  @IsOptional() @IsBoolean() online?: boolean;
  @IsOptional() @IsString() @MaxLength(300) @Matches(/^https:\/\//, { message: 'Havola https:// bilan boşlansin.' }) meetLink?: string;
}

export class UpdateMakeupSettingsDto {
  @Type(() => Number) @IsInt() @Min(0) @Max(100_000_000) teacherRate: number;
  @Matches(DATE, { message: 'Sana YYYY-MM-DD körinişida bölsin.' }) makeupFrom: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(1000) noShowCoins?: number;
}
