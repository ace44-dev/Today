import { IsDateString, IsIn, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { UPLOAD_PATH } from '../uploads/upload-path.js';

export const RESULT_TYPE_IDS = ['cefr', 'ielts', 'toefl', 'milliy', 'olimpiada', 'boshqa'] as const;
export type ResultTypeId = (typeof RESULT_TYPE_IDS)[number];

/** Natija turi bo'yicha beriladigan KPI (mijoz ko'rsatadigan qiymatlar bilan bir xil). */
export const RESULT_KPI: Record<ResultTypeId, number> = {
  cefr: 10, ielts: 15, toefl: 15, milliy: 12, olimpiada: 20, boshqa: 3,
};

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
  @Matches(UPLOAD_PATH, { message: 'Fayl manzili noto‘g‘ri. Avval faylni yuklang.' }) @MinLength(1, { message: 'Natija faylini yuklang.' })
  fileUrl: string;
  @IsString() @MaxLength(200) fileName: string;
}

export class FlagResultDto {
  @IsString() @MinLength(5, { message: 'Sababni kamida bir necha so‘z bilan yozing.' }) @MaxLength(500) reason: string;
}
