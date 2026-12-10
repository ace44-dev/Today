import { IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

export class StartStudentTestDto {
  @IsString()
  @MaxLength(100)
  subject: string;

  /** Vaqt chegarasi, daqiqa. Berilmasa — cheksiz. */
  @IsOptional()
  @IsInt()
  @Min(5)
  @Max(240)
  timeLimitMin?: number;

  /** Har darajada minimal to'g'ri javoblar soni (3 yoki 4). Kamroq bo'lsa test to'xtaydi. */
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(8)
  minCorrect?: number;
}
