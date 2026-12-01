import { ArrayMaxSize, ArrayMinSize, IsArray, IsInt, IsString, Max, MaxLength, Min } from 'class-validator';

export class CreateStudentTestResultDto {
  @IsString()
  @MaxLength(100)
  subject: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(30)
  @IsInt({ each: true })
  @Min(-1, { each: true })
  @Max(3, { each: true })
  answers: number[];
}
