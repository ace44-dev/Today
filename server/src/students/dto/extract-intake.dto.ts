import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class ExtractIntakeDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(6000)
  transcript: string;
}
