import { ArrayMaxSize, ArrayMinSize, IsArray, IsInt, IsString, Max, MaxLength, Min } from 'class-validator';
import { EXAM_LEVEL_COUNT, EXAM_MAX_QUESTIONS_PER_LEVEL } from '../../exam/exam-scoring.js';

/** Bitta testdagi savollarning eng ko'pi (darajalar soni × har darajadagi savol). */
export const MAX_TEST_ANSWERS = EXAM_LEVEL_COUNT * EXAM_MAX_QUESTIONS_PER_LEVEL;

export class CreateStudentTestResultDto {
  @IsString()
  @MaxLength(100)
  subject: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_TEST_ANSWERS)
  @IsInt({ each: true })
  @Min(-1, { each: true })
  @Max(3, { each: true })
  answers: number[];
}
