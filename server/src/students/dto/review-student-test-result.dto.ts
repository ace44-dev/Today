import { IsInt, Max, Min } from 'class-validator';

export class ReviewStudentTestResultDto {
  @IsInt()
  @Min(1)
  @Max(4)
  reached_level: number;
}
