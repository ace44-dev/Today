import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDateString,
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
import { IsUploadPath } from '../uploads/upload-path.js';

/** To'lov usullari bazadagi `payment_methods` jadvalida; so'rovdagi kalitni servis tekshiradi. */
export const PAYMENT_METHOD_LABEL_MAX = 30;

export class PaymentMethodDto {
  @IsString()
  @MaxLength(PAYMENT_METHOD_LABEL_MAX)
  label: string;
}

export class UpdatePaymentMethodDto {
  @IsOptional()
  @IsString()
  @MaxLength(PAYMENT_METHOD_LABEL_MAX)
  label?: string;

  @IsOptional()
  @IsBoolean()
  active?: boolean;
}

export class CoursePriceItemDto {
  @IsString()
  @MaxLength(150)
  course: string;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(100_000_000_000)
  price: number;
}

export class SaveCoursePricesDto {
  @IsArray()
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => CoursePriceItemDto)
  items: CoursePriceItemDto[];
}

export class CreatePaymentDto {
  @IsUUID()
  studentId: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  groupId?: number;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(100_000_000_000)
  amount: number;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  method?: string;

  @IsOptional()
  @IsDateString({ strict: true })
  paidAt?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string;

  /** To'lov/xarajat cheki (yuklangan fayl yo'li). */
  @IsUploadPath()
  receiptUrl?: string;
}

/** O'qituvchi foizi (0-100). */
export class SetTeacherShareDto {
  @Type(() => Number) @IsNumber() @Min(0) @Max(100)
  pct!: number;
}

export class CreateExpenseDto {
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  category: string;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(100_000_000_000)
  amount: number;

  @IsOptional()
  @IsDateString({ strict: true })
  spentAt?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string;

  /** To'lov/xarajat cheki (yuklangan fayl yo'li). */
  @IsUploadPath()
  receiptUrl?: string;
}
