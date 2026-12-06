import { PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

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
}

export class UpdateGroupDto extends PartialType(CreateGroupDto) {
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class AddGroupMemberDto {
  @IsUUID()
  studentId: string;
}
