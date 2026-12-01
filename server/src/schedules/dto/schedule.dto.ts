import { PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export class CreateScheduleDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  courseId: number;

  /** 1 = dushanba ... 7 = yakshanba */
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(7)
  dayOfWeek: number;

  @IsString()
  @Matches(TIME, { message: 'Boshlanish vaqti HH:MM formatida bo‘lishi kerak.' })
  startTime: string;

  @IsString()
  @Matches(TIME, { message: 'Tugash vaqti HH:MM formatida bo‘lishi kerak.' })
  endTime: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  room?: string;
}

export class UpdateScheduleDto extends PartialType(CreateScheduleDto) {}
