import { Type } from 'class-transformer';
import {
  IsDateString,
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
  ValidateIf,
} from 'class-validator';
import { IsUploadPath } from '../uploads/upload-path.js';

export const PAYMENT_METHODS = ['cash', 'card', 'transfer'] as const;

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
  @IsIn(PAYMENT_METHODS)
  method?: (typeof PAYMENT_METHODS)[number];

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

  /** Xarajat filiali (ixtiyoriy). Moliyachi uchun doim o'z filiali. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  filialId?: number;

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

export class SetFinanceTargetDto {
  /** Moliyachi filiali (null — biriktirilmagan: u hech narsa ko'rmaydi). */
  @ValidateIf((_, value) => value !== null)
  @Type(() => Number)
  @IsInt()
  @Min(1)
  filialId: number | null;

  /** Oylik reja (so'm). */
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100_000_000_000)
  plan: number;

  /** Reja 100% bajarilganda beriladigan mukofot (so'm). KPI sifatida yoziladi. */
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100_000_000_000)
  bonus: number;
}
