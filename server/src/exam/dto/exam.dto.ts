import { PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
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

  @IsString()
  @MinLength(1)
  @MaxLength(300)
  answer: string;
}

export class UpdateExamQuestionDto extends PartialType(CreateExamQuestionDto) {
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
