
import {
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CreateApplicationDto {
  @IsString()
  @IsNotEmpty()
  @MinLength(3)
  @MaxLength(100)
  fullName: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(30)
  @Matches(/^\+?[0-9][0-9\s()-]{6,28}$/, {
    message: 'Telefon raqami noto‘g‘ri formatda.',
  })
  phone: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  course: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  message?: string;
}
