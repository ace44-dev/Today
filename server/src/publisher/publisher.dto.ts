import { Type } from 'class-transformer';
import { IsBoolean, IsNumber, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';

/** Portaldagi 5 bosqich (backenddagi holatlarga xaritalanadi). */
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
