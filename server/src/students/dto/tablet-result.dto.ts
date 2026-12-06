import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsIn,
  IsInt,
  IsObject,
  Min,
  ValidateNested,
} from 'class-validator';

export class CefrSkillResultDto {
  @IsIn(['listening', 'reading'])
  skill: 'listening' | 'reading';

  @IsInt()
  @Min(0)
  correct: number;

  @IsInt()
  @Min(1)
  total: number;
}

export class CefrResultDto {
  @ValidateNested({ each: true })
  @Type(() => CefrSkillResultDto)
  @ArrayMinSize(2)
  @ArrayMaxSize(2)
  skills: CefrSkillResultDto[];
}

/** Psixologik so'rovnoma: savol id → tanlangan variant indeksi. */
export class SurveyDto {
  @IsObject()
  answers: Record<string, number>;
}
