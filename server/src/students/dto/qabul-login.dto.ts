import { IsString, MaxLength, MinLength } from 'class-validator';

export class QabulLoginDto {
  @IsString()
  @MinLength(3)
  @MaxLength(120)
  username: string;

  @IsString()
  @MinLength(6)
  @MaxLength(120)
  password: string;
}
