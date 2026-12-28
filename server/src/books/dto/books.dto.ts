import { PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsBoolean, IsInt, IsNumber, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength } from 'class-validator';

export class CreateBookDto {
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  title: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  subject?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  grade?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(5000)
  pages?: number;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  /** O'quvchiga sotish narxi (bir nusxa). Bo'sh bo'lsa olish narxiga teng hisoblanadi. */
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(1_000_000_000)
  salePrice?: number;

  /** Nashriyotdan olish narxi (bir nusxa). Buyurtma berilganda shu narx qayd etiladi. */
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(1_000_000_000)
  price?: number;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  category?: string;

  /** Yuklangan muqova (`/uploads/...`); bo'sh qator — muqovani olib tashlash. */
  @IsOptional()
  @Matches(/^(\/uploads\/[\w.-]+)?$/, { message: 'Muqova manzili notöğri. Avval rasmni yuklang.' })
  coverImage?: string;

  /** Yuklangan PDF (`/uploads/...`); bo'sh qator — faylni olib tashlash. */
  @IsOptional()
  @Matches(/^(\/uploads\/[\w.-]+)?$/, { message: 'Fayl manzili notöğri. Avval faylni yuklang.' })
  fileUrl?: string;
}

export class UpdateBookDto extends PartialType(CreateBookDto) {
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
