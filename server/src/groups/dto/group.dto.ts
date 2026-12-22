import { PartialType } from '@nestjs/swagger';
import { DEPARTURE_REASON_KEYS, type DepartureReason } from '../departure-reasons.js';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { GroupScheduleItemDto } from '../../school/dto/school.dto.js';

export class CreateGroupDto {
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name: string;

  @IsString()
  @MinLength(2)
  @MaxLength(100)
  subject: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(4)
  level: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  capacity?: number;

  /** Xona (sinf). null bo'lsa biriktirish olib tashlanadi. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  roomId?: number | null;

  /** Oylik to'lov narxi (so'm). 0 — narx yo'q, qarz hisoblanmaydi. */
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(1_000_000_000)
  monthlyFee?: number;

  /** Guruh o'qituvchisi (foydalanuvchi id). null — olib tashlash. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  teacherId?: number | null;

  /** Guruh menejeri (foydalanuvchi id). null — hech kimga biriktirilmagan (filialdagi hamma menejerga ochiq). */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  managerId?: number | null;

  /** Guruh moliyachisi (foydalanuvchi id). null — hech kimga biriktirilmagan. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  accountantId?: number | null;

  /** Haftalik dars jadvali (bo'sh massiv — jadval yo'q). O'qituvchi jurnaliga ham ko'chadi. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(7)
  @ValidateNested({ each: true })
  @Type(() => GroupScheduleItemDto)
  schedule?: GroupScheduleItemDto[];
}

export class UpdateGroupDto extends PartialType(CreateGroupDto) {
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class RemoveGroupMemberDto {
  @IsIn(DEPARTURE_REASON_KEYS)
  reason: DepartureReason;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  note?: string;
}

export class AddGroupMemberDto {
  @IsUUID()
  studentId: string;
}
