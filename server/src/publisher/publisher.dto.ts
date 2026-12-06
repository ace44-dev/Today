import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsInt,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

/** Portaldagi 5 bosqich (backenddagi holatlarga xaritalanadi). */
export const PORTAL_STAGES = [
  'new',
  'preparing',
  'ready',
  'delivering',
  'delivered',
] as const;
export type PortalStage = (typeof PORTAL_STAGES)[number];

export class PortalStatusDto {
  @IsIn(PORTAL_STAGES)
  status: PortalStage;
}

export class PortalBookDto {
  @IsString()
  @MinLength(2)
  @MaxLength(140)
  title: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  category?: string;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(1_000_000_000)
  price: number;

  @IsOptional()
  @IsBoolean()
  active?: boolean;

  /** Tannarx (bir nusxa). Bo'sh bo'lsa foyda hisoblanmaydi. */
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100_000_000_000)
  costPrice?: number;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  cover?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  coverColor?: string;

  /** Rasm (data URL). Taxminan 1.5 MB gacha. */
  @IsOptional()
  @IsString()
  @MaxLength(2_000_000)
  coverImage?: string;
}

export class PortalPaymentDto {
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  branch: string;

  /** Ko'rsatilsa, to'lov avvalo shu buyurtmaga yoziladi; ortig'i filialning boshqa qarzlariga o'tadi. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  orderId?: number;

  @IsOptional()
  @IsDateString({ strict: true })
  date?: string;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(100_000_000_000)
  amount: number;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  note?: string;
}

/** To'lovni tahrirlash: summa, sana, izoh va (ixtiyoriy) birinchi to'lanadigan buyurtma. */
export class PortalPaymentUpdateDto {
  @IsOptional()
  @IsDateString({ strict: true })
  date?: string;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(100_000_000_000)
  amount: number;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  note?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  orderId?: number;
}
