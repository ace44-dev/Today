import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Matches,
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

/** Superadmin: to'lovni tahrirlash (berilgan maydonlar o'zgaradi). */
export class UpdatePaymentDto {
  @IsOptional() @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) @Max(100_000_000_000)
  amount?: number;

  @IsOptional() @IsString() @MaxLength(20)
  method?: string;

  @IsOptional() @IsDateString({ strict: true })
  paidAt?: string;

  @IsOptional() @IsString() @MaxLength(1000)
  note?: string;
}

/** Superadmin: xarajatni tahrirlash. */
export class UpdateExpenseDto {
  @IsOptional() @IsString() @MinLength(2) @MaxLength(100)
  category?: string;

  /** Naqd (kassadan) yoki karta: kassa qoldig'iga ta'sir qiladi. */
  @IsOptional() @IsIn(['cash', 'card'])
  method?: 'cash' | 'card';

  @IsOptional() @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) @Max(100_000_000_000)
  amount?: number;

  @IsOptional() @IsDateString({ strict: true })
  spentAt?: string;

  @IsOptional() @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value)) @IsString()
  @MinLength(5, { message: 'Xarajat nimaga işlatilganini yozing (kamida 5 harf).' }) @MaxLength(1000)
  note?: string;
}

/** O'qituvchi yoki support oyligi to'landi belgisi. */
export class TeacherPayoutDto {
  @Matches(/^\d{4}-(0[1-9]|1[0-2])$/, { message: 'Oy YYYY-MM körinişida bölsin.' })
  period!: string;

  @Type(() => Number) @IsInt() @Min(1)
  userId!: number;

  @IsIn(['teacher', 'support'])
  kind!: 'teacher' | 'support';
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

  @IsOptional() @IsIn(['cash', 'card'])
  method?: 'cash' | 'card';

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(100_000_000_000)
  amount: number;

  @IsOptional()
  @IsDateString({ strict: true })
  spentAt?: string;

  /** Nimaga ishlatildi: majburiy, superadmin statistikada ko'radi. */
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(5, { message: 'Xarajat nimaga işlatilganini yozing (kamida 5 harf).' })
  @MaxLength(1000)
  note!: string;

  /** To'lov/xarajat cheki (yuklangan fayl yo'li). */
  @IsUploadPath()
  receiptUrl?: string;
}
