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

  /** Har bosqichdagi 15 savoldan minimal to'g'ri javoblar soni (5 yoki 6). Kamroq bo'lsa test to'xtaydi. */
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(15)
  minCorrect?: number;
}
