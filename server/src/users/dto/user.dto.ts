import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEmail,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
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
    message: 'Telefon raqami notöğri formatda.',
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

  /** Filial (markaziy bo'lmagan rollar uchun majburiy; yuristdan boshqasida bitta). */
  @IsOptional()
  @IsInt()
  @Min(1)
  filialId?: number | null;

  /** Yurist biriktirilgan filiallar (kamida bitta). */
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @IsInt({ each: true })
  filialIds?: number[];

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

  /** Login (email) xatosini tuzatish uchun. */
  @IsOptional()
  @IsEmail()
  @MaxLength(150)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  email?: string;

  /** Bo'sh qator — telefon o'chiriladi. */
  @ValidateIf((_, value) => value !== '')
  @IsOptional()
  @IsString()
  @Matches(/^\+?[0-9][0-9\s()-]{6,28}$/, {
    message: 'Telefon raqami notöğri formatda.',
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

  /** Filial (markaziy bo'lmagan rollar uchun; yuristdan boshqasida bitta). */
  @IsOptional()
  @IsInt()
  @Min(1)
  filialId?: number | null;

  /** Yurist biriktirilgan filiallar (kamida bitta). */
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @IsInt({ each: true })
  filialIds?: number[];

  /** O'qituvchi fani (faqat `teacher` roli uchun). */
  @IsOptional()
  @IsString()
  @MaxLength(100)
  subject?: string;

  /** Profil rasmi (yuklangan fayl yo'li). Bo'sh qator — olib tashlash. */
  @IsUploadPath()
  avatarUrl?: string;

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
