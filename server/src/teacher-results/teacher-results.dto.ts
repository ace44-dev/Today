import { IsBoolean, IsDateString, IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength } from 'class-validator';
import { UPLOAD_PATH } from '../uploads/upload-path.js';

export const RESULT_TYPE_IDS = ['cefr', 'ielts', 'toefl', 'milliy', 'olimpiada', 'boshqa'] as const;
export type ResultTypeId = (typeof RESULT_TYPE_IDS)[number];

export class CreateTeacherResultDto {
  @IsString() @MinLength(3) @MaxLength(150) studentName: string;
  @IsString() @MaxLength(200) groupName: string;
  @IsIn(RESULT_TYPE_IDS) typeId: ResultTypeId;
  @IsString() @MinLength(1) @MaxLength(60) score: string;
  @IsString() @MaxLength(150) organization: string;
  @IsString() @MaxLength(80) certificateNo: string;
  @IsDateString({ strict: true }) examDate: string;
  @IsString() @MaxLength(2000) note: string;
  /** Yuklangan sertifikat fayli (majburiy). */
  @Matches(UPLOAD_PATH, { message: 'Fayl manzili notöğri. Avval faylni yuklang.' }) @MinLength(1, { message: 'Natija faylini yuklang.' })
  fileUrl: string;
  @IsString() @MaxLength(200) fileName: string;
  /** Tugatilgan guruhdagi o'quvchi yozuvi: berilsa ism va guruh shu yozuvdan olinadi. */
  @IsOptional() @IsInt() @Min(1) groupResultId?: number;
}

export class SaveResultRuleDto {
  @IsInt() @Min(1) @Max(365) deadlineDays: number;
  @IsOptional() @IsIn([...RESULT_TYPE_IDS, '']) minType?: string | null;
  @IsOptional() @IsString() @MaxLength(20) minLevel?: string | null;
  @IsInt() @Min(0) @Max(100_000_000) finePerStudent: number;
}

export class MarkAbsentDto {
  @IsString() @MinLength(5, { message: 'Sababni yozing (kamida bir necha so‘z).' }) @MaxLength(500) reason: string;
}

export class ConfirmAbsentDto {
  @IsBoolean() approve: boolean;
  @IsOptional() @IsString() @MaxLength(500) note?: string;
}

export class FlagResultDto {
  @IsString() @MinLength(5, { message: 'Sababni kamida bir neça söz bilan yozing.' }) @MaxLength(500) reason: string;
}
