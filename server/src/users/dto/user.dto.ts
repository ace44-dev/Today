import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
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

  @IsString()
  @MinLength(8)
  @MaxLength(128)
  password: string;

  @IsIn(STAFF_ROLES)
  role: StaffRole;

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

  /** Berilsa, parol almashtiriladi. */
  @IsOptional()
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  password?: string;
}
