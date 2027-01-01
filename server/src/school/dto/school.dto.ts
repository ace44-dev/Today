import { IsUploadPath } from '../../uploads/upload-path.js';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsEmail,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

export class CreateTeacherDto {
  @IsString() @IsNotEmpty() @MaxLength(150)
  full_name: string;

  @IsEmail() @MaxLength(255)
  email: string;

  @IsString() @MinLength(8) @MaxLength(100)
  password: string;
}

export class GroupScheduleItemDto {
  @IsInt() @Min(1) @Max(7)
  day_of_week: number;

  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/)
  start_time: string;

  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/)
  end_time: string;
}

export class CreateSchoolGroupDto {
  @IsString() @IsNotEmpty() @MaxLength(120)
  name: string;

  @IsInt() @Min(1)
  teacher_id: number;

  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(7)
  @ValidateNested({ each: true }) @Type(() => GroupScheduleItemDto)
  schedule: GroupScheduleItemDto[];
}

export class CreateSchoolStudentDto {
  @IsString() @IsNotEmpty() @MaxLength(180)
  full_name: string;

  @IsString() @MaxLength(50)
  grade: string;

  @IsOptional() @IsString() @MaxLength(120)
  admission_level?: string;

  @IsOptional() @IsUUID()
  intake_id?: string;
}

export class CreateLessonPlanDto {
  @IsInt() @Min(1)
  group_id: number;

  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  lesson_date: string;

  @IsString() @IsNotEmpty() @MaxLength(240)
  topic: string;
}

export class PhoneReasonDto {
  @IsInt() @Min(1)
  studentId: number;

  @IsOptional() @IsIn(['no_phone', 'not_brought', 'sent'])
  reason?: 'no_phone' | 'not_brought' | 'sent' | null;
}

export class JournalEntryDto {
  @IsInt() @Min(1)
  student_id: number;

  @IsOptional() @IsInt() @Min(1) @Max(5)
  lesson_grade?: number | null;

  @IsOptional() @IsInt() @Min(1) @Max(5)
  homework_grade?: number | null;

  @IsOptional() @IsInt() @Min(1) @Max(5)
  conduct_grade?: number | null;

  @IsIn(['present', 'absent', 'late'])
  attendance: 'present' | 'absent' | 'late';

  @IsString() @MaxLength(500)
  note: string;
}

export class SaveLessonJournalDto {
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  lesson_date: string;

  @IsString() @MaxLength(2000)
  homework: string;

  /** Dars materiali (yuklangan fayl yo'li). Bo'sh qator — olib tashlash; yuborilmasa o'zgarmaydi. */
  @IsUploadPath()
  materialUrl?: string;

  @IsOptional() @IsString() @MaxLength(200)
  materialName?: string;

  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(100)
  @ValidateNested({ each: true }) @Type(() => JournalEntryDto)
  entries: JournalEntryDto[];
}
