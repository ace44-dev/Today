import { PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsUploadPath } from '../uploads/upload-path.js';
import { IsBoolean, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength } from 'class-validator';

/** Yuklangan fayl (`/uploads/...`) yoki sayt ichidagi statik rasm (`/teachers/...`). */
const IMAGE_PATH = /^(\/(uploads|teachers)\/[\w.-]+)?$/;

export class CreateSiteTeacherDto {
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name: string;

  @IsOptional() @IsString() @MaxLength(160)
  subject?: string;

  @IsOptional() @IsString() @MaxLength(40)
  experience?: string;

  @IsOptional() @IsString() @MaxLength(120)
  tag?: string;

  @IsOptional()
  @Matches(IMAGE_PATH, { message: 'Rasm manzili noto‘g‘ri. Avval rasmni yuklang.' })
  imageUrl?: string;

  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(1000)
  sortOrder?: number;
}

export class UpdateSiteTeacherDto extends PartialType(CreateSiteTeacherDto) {
  @IsOptional() @IsBoolean()
  isActive?: boolean;
}

export class CreateGalleryItemDto {
  @Matches(/^\/uploads\/[\w.-]+$/, { message: 'Rasm manzili noto‘g‘ri. Avval rasmni yuklang.' })
  imageUrl: string;

  @IsOptional() @IsString() @MaxLength(160)
  caption?: string;
}

export class UpdateGalleryItemDto {
  @IsOptional() @IsString() @MaxLength(160)
  caption?: string;

  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(1000)
  sortOrder?: number;
}

export class UpdateSiteInfoDto {
  @IsUploadPath() logoUrl?: string;
  @IsOptional() @IsString() @MaxLength(40) phone?: string;
  @IsOptional() @IsString() @MaxLength(200) address?: string;
  @IsOptional() @IsString() @MaxLength(300) @Matches(/^(https:\/\/.*)?$/, { message: 'Havola https:// bilan boshlanishi kerak.' }) instagram?: string;
  @IsOptional() @IsString() @MaxLength(300) @Matches(/^(https:\/\/.*)?$/, { message: 'Havola https:// bilan boshlanishi kerak.' }) telegram?: string;
  @IsOptional() @IsString() @MaxLength(300) @Matches(/^(https:\/\/.*)?$/, { message: 'Havola https:// bilan boshlanishi kerak.' }) mapLink?: string;
}
