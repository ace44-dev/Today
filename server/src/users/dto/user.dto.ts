import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEmail,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { IsUploadPath } from '../../uploads/upload-path.js';
import { STAFF_ROLES, type StaffRole } from '../../auth/roles.js';

export class SetAvatarDto {
  @IsUploadPath()
  avatarUrl?: string;
}

export class CreateUserDto {
  @IsString()
  @MinLength(3)
  @MaxLength(150)
  fullName: string;

  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail()
  @MaxLength(255)
  email: string;

  @IsOptional()
  @IsString()
  @Matches(/^\+?[0-9][0-9\s()-]{6,28}$/, {
    message: 'Telefon raqami noto‘g‘ri formatda.',
  })
  phone?: string;

  /** Bo'sh qoldirilsa tizim vaqtinchalik parol yaratadi va javobda bir marta qaytaradi. */
  @IsOptional()
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  password?: string;

  @IsIn(STAFF_ROLES)
  role: StaffRole;

  /** Oylik maosh (so'm). */
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(1_000_000_000)
  monthlySalary?: number;

  /** Lavozim. Bo'sh qator — o'chiriladi. */
  @IsOptional()
  @IsString()
  @MaxLength(120)
  position?: string;

  /** Filial nomi (faqat `branch` roli uchun). */
  @IsOptional()
  @IsString()
  @MaxLength(120)
  branchName?: string;

  /** O'qituvchi fani (faqat `teacher` roli uchun). */
  @IsOptional()
  @IsString()
  @MaxLength(100)
  subject?: string;

  /** Profil rasmi (yuklangan fayl yo'li). Bo'sh qator — olib tashlash. */
  @IsUploadPath()
  avatarUrl?: string;
}

export class UpdateUserDto {
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(150)
  fullName?: string;

  @IsOptional()
  @IsString()
  @Matches(/^\+?[0-9][0-9\s()-]{6,28}$/, {
    message: 'Telefon raqami noto‘g‘ri formatda.',
  })
  phone?: string;

  @IsOptional()
  @IsIn(STAFF_ROLES)
  role?: StaffRole;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  /** Lavozim. Bo'sh qator — o'chiriladi. */
  @IsOptional()
  @IsString()
  @MaxLength(120)
  position?: string;

  /** Filial nomi (faqat `branch` roli uchun). */
  @IsOptional()
  @IsString()
  @MaxLength(120)
  branchName?: string;

  /** O'qituvchi fani (faqat `teacher` roli uchun). */
  @IsOptional()
  @IsString()
  @MaxLength(100)
  subject?: string;

  /** true — ketma-ket xato urinishlar tufayli qo'yilgan qulfni olib tashlaydi. */
  @IsOptional()
  @IsBoolean()
  unlock?: boolean;

  /** Oylik maosh (so'm). null — maosh belgilanmagan. */
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(1_000_000_000)
  monthlySalary?: number | null;

  /** Berilsa, parol almashtiriladi. */
  @IsOptional()
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  password?: string;
}
