import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsEmail,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { STAFF_ROLES, type StaffRole } from '../../auth/roles.js';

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

  /** Planshet raqami 1–5 (faqat `tablet` roli uchun); null — olib tashlash. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(5)
  tabletNo?: number | null;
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

  /** Planshet raqami 1–5 (faqat `tablet` roli uchun); null — olib tashlash. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(5)
  tabletNo?: number | null;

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
