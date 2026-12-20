import { Type } from 'class-transformer';
import {
  ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsDateString, IsIn, IsInt, IsOptional, IsString, Matches, Max,
  MaxLength, Min, MinLength, ValidateNested,
} from 'class-validator';
import { IsUploadPath } from '../uploads/upload-path.js';

export class EventRoleInputDto {
  @IsString() @MinLength(1) @MaxLength(100) name: string;
  @Type(() => Number) @IsInt() @Min(1) @Max(1000) kpi: number;
  @Type(() => Number) @IsInt() @Min(1) @Max(1000) slots: number;
}

export class CreateEventDto {
  @IsString() @MinLength(3) @MaxLength(200) title: string;
  @IsOptional() @IsString() @MaxLength(3000) description?: string;
  @IsDateString({ strict: true }) date: string;
  @IsOptional() @Matches(/^(\d{2}:\d{2})?$/, { message: 'Vaqt HH:MM körinişida bölsin.' }) time?: string;
  @IsOptional() @IsString() @MaxLength(200) place?: string;
  /** true bo'lsa tadbir ikkala filial uchun umumiy (filial_id NULL), aks holda faqat joriy filial uchun. */
  @IsOptional() @IsBoolean() common?: boolean;
  /** Tadbir afishasi (yuklangan fayl yo'li). */
  @IsUploadPath() imageUrl?: string;
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(30) @ValidateNested({ each: true }) @Type(() => EventRoleInputDto)
  roles: EventRoleInputDto[];
}

export class AttendanceDto {
  @Type(() => Number) @IsInt() roleId: number;
  @Type(() => Number) @IsInt() teacherId: number;
  @IsBoolean() attended: boolean;
}

export class AppealDto {
  @IsIn(['attendance', 'other']) kind: 'attendance' | 'other';
  @IsString() @MaxLength(3000) reason: string;
}

export class ResolveAppealDto {
  @IsIn(['accepted', 'rejected']) decision: 'accepted' | 'rejected';
  @IsOptional() @IsString() @MaxLength(3000) response?: string;
}
