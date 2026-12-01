import { IsString, MaxLength } from 'class-validator';

export class StartStudentTestDto {
  @IsString()
  @MaxLength(100)
  subject: string;
}
