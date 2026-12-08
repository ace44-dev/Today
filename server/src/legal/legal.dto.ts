import { Type } from 'class-transformer';
import { IsDateString, IsIn, IsNumber, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, MinLength } from 'class-validator';

export const SOURCES = ['finance', 'academic', 'other'] as const;
export const CATEGORIES = ['debt', 'refusal', 'contract', 'other'] as const;
export const OUTCOMES = ['paid', 'plan', 'withdrawn'] as const;
export const STAGES = ['reminder', 'notice', 'claim', 'court', 'settled'] as const;
export const CHANNELS = ['call', 'sms', 'visit', 'letter'] as const;
export const PROMISE_STATUSES = ['pending', 'kept', 'broken'] as const;

const MONEY_MAX = 100_000_000_000;

export class CreateCaseDto {
  @IsIn(SOURCES) source: (typeof SOURCES)[number];
  @IsIn(CATEGORIES) category: (typeof CATEGORIES)[number];
  @IsOptional() @IsIn(['normal', 'high']) priority?: 'normal' | 'high';
  @IsString() @MinLength(3) @MaxLength(200) title: string;
  @IsOptional() @IsString() @MaxLength(3000) description?: string;
  @IsOptional() @IsUUID() studentId?: string;
  @IsString() @MinLength(1) @MaxLength(150) studentName: string;
  @IsOptional() @IsString() @MaxLength(200) groupName?: string;
  @Type(() => Number) @IsNumber() @Min(0) @Max(MONEY_MAX) amount: number;
}

export class NoteDto {
  @IsString() @MinLength(1) @MaxLength(2000) text: string;
}

export class ResolveCaseDto {
  @IsIn(OUTCOMES) outcome: (typeof OUTCOMES)[number];
  @Type(() => Number) @IsNumber() @Min(0) @Max(MONEY_MAX) recoveredAmount: number;
  @IsOptional() @IsString() @MaxLength(2000) note?: string;
}

export class FailCaseDto {
  @IsString() @MinLength(3) @MaxLength(2000) reason: string;
}

export class StageDto {
  @IsIn(STAGES) stage: (typeof STAGES)[number];
}

export class ContactDto {
  @IsIn(CHANNELS) channel: (typeof CHANNELS)[number];
  @IsString() @MinLength(3) @MaxLength(2000) result: string;
}

export class PromiseDto {
  @IsDateString({ strict: true }) date: string;
  @Type(() => Number) @IsNumber() @Min(1) @Max(MONEY_MAX) amount: number;
}

export class PromiseStatusDto {
  @IsIn(PROMISE_STATUSES) status: (typeof PROMISE_STATUSES)[number];
}

export class AttachmentDto {
  @Matches(/^\/uploads\/[\w.-]+$/, { message: 'Fayl manzili noto‘g‘ri. Avval faylni yuklang.' })
  url: string;
  @IsOptional() @IsString() @MaxLength(200) name?: string;
}
