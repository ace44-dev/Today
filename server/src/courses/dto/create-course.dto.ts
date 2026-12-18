
import { IsUploadPath } from '../../uploads/upload-path.js';
import {
  IsBoolean,
  IsNumber,
  IsOptional,
  IsString,
  IsInt,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { Type } from 'class-transformer';

export class CreateCourseDto {
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  title: string;

  @IsString()
  @MinLength(2)
  @MaxLength(180)
  slug: string;

  /** Ixtiyoriy: saytdagi kurs kartasida qisqa izoh. */
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  description?: string;

  @IsString()
  @MaxLength(100)
  category: string;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  price: number;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  durationWeeks: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  /** Kurs rasmi (yuklangan fayl yo'li). */
  @IsUploadPath()
  imageUrl?: string;
}
