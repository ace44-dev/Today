import {
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';

export class LoginDto {
  /** Email yoki telefon — kamida bittasi kerak. */
  @ValidateIf((dto: LoginDto) => !dto.phone)
  @IsNotEmpty({ message: 'Email yoki telefon raqamni kiriting.' })
  @IsEmail({}, { message: 'Email manzili noto‘g‘ri.' })
  @MaxLength(255, { message: 'Email juda uzun.' })
  email?: string;

  /** O'qituvchi telefon raqami: +998 90 123 45 67, 90 123-45-67 kabi shakllar qabul qilinadi. */
  @IsOptional()
  @Matches(/^\+?[0-9\s()-]{9,20}$/, { message: 'Telefon raqami noto‘g‘ri.' })
  phone?: string;

  @IsString({ message: 'Parolni kiriting.' })
  @IsNotEmpty({ message: 'Parolni kiriting.' })
  @MinLength(6, { message: 'Parol kamida 6 belgidan iborat bo‘lishi kerak.' })
  @MaxLength(128, { message: 'Parol juda uzun.' })
  password: string;
}
