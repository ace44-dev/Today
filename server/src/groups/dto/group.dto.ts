import { PartialType } from '@nestjs/swagger';
import { DEPARTURE_REASON_KEYS, type DepartureReason } from '../departure-reasons.js';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ValidateIf,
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
  /** false: kutilayotgan guruh (öquvçilar yig'ilmoqda, hali oçilmagan). */
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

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

export class CreateDepartureReasonDto {
  @IsString()
  @MinLength(3)
  @MaxLength(120)
  label: string;
}

export class UpdateDepartureReasonDto {
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(120)
  label?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateGroupDto extends PartialType(CreateGroupDto) {
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class RemoveGroupMemberDto {
  /** Eski mijozlar uchun bitta sabab (ixtiyoriy). */
  @IsOptional()
  @IsIn(DEPARTURE_REASON_KEYS)
  reason?: DepartureReason;

  /** Tanlangan sabablar (`departure_reasons` kalitlari); `reason` berilmasa majburiy. */
  @ValidateIf((body: RemoveGroupMemberDto) => !body.reason)
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(6)
  @IsString({ each: true })
  @MaxLength(40, { each: true })
  reasons?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(300)
  note?: string;
}

export class AddGroupMemberDto {
  @IsUUID()
  studentId: string;
}
