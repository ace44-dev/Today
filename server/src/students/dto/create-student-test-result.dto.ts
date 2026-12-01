import { IsInt, IsString, Max, MaxLength, Min } from 'class-validator';

export class CreateStudentTestResultDto {
  @IsString()
  @MaxLength(100)
  subject: string;

  @IsInt()
  @Min(0)
  score: number;

  @IsInt()
  @Min(1)
  @Max(30)
  total: number;

  @IsInt()
  @Min(1)
  @Max(3)
  reached_level: number;
}
