import { PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class CreateExamQuestionDto {
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  subject: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(3)
  level: number;

  @IsString()
  @MinLength(3)
  @MaxLength(500)
  prompt: string;

  /** To'g'ri javob. `options` berilmasa majburiy. */
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(300)
  answer?: string;

  /** 2–8 ta javob varianti. Berilsa `correctIndex` majburiy. */
  @IsOptional()
  @IsArray()
  @ArrayMinSize(2)
  @ArrayMaxSize(8)
  @IsString({ each: true })
  @MinLength(1, { each: true })
  @MaxLength(300, { each: true })
  options?: string[];

  /** `options` ichida to'g'ri javobning indeksi (0 dan variantlar soni − 1 gaça). */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(3)
  correctIndex?: number;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  topic?: string;
}

export class UpdateExamQuestionDto extends PartialType(CreateExamQuestionDto) {
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
