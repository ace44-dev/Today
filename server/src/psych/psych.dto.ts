import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsIn, IsOptional, IsString, MaxLength, MinLength, ValidateNested } from 'class-validator';

export const PSYCH_CATEGORIES = ['family', 'study', 'character'] as const;
export type PsychCategory = (typeof PSYCH_CATEGORIES)[number];

export class PsychOptionDto {
  @IsString() @MinLength(1, { message: 'Variant matnini kiriting.' }) @MaxLength(200) text: string;
  /** O'qituvchi/menejer e'tiborini talab qiladigan javob (o'quvchiga ko'rsatilmaydi). */
  @IsOptional() @IsBoolean() flag?: boolean;
}

export class CreatePsychQuestionDto {
  @IsIn(PSYCH_CATEGORIES) category: PsychCategory;
  @IsString() @MinLength(5, { message: 'Savol matnini kiriting.' }) @MaxLength(400) prompt: string;
  @IsArray() @ArrayMinSize(2, { message: 'Kamida 2 ta variant kerak.' }) @ArrayMaxSize(6) @ValidateNested({ each: true }) @Type(() => PsychOptionDto)
  options: PsychOptionDto[];
}

export class UpdatePsychQuestionDto {
  @IsOptional() @IsIn(PSYCH_CATEGORIES) category?: PsychCategory;
  @IsOptional() @IsString() @MinLength(5) @MaxLength(400) prompt?: string;
  @IsOptional() @IsArray() @ArrayMinSize(2, { message: 'Kamida 2 ta variant kerak.' }) @ArrayMaxSize(6) @ValidateNested({ each: true }) @Type(() => PsychOptionDto)
  options?: PsychOptionDto[];
  @IsOptional() @IsBoolean() isActive?: boolean;
}

export class MovePsychQuestionDto {
  @IsIn(['up', 'down']) direction: 'up' | 'down';
}
