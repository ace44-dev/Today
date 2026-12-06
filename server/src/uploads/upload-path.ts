import { applyDecorators } from '@nestjs/common';
import { IsOptional, Matches } from 'class-validator';

/** Faqat serverga yuklangan fayl yo'li (`/uploads/<nom>`); bo'sh qator — faylni olib tashlash. */
export const UPLOAD_PATH = /^(\/uploads\/[\w.-]+)?$/;

export const IsUploadPath = () =>
  applyDecorators(
    IsOptional(),
    Matches(UPLOAD_PATH, { message: 'Fayl manzili noto‘g‘ri. Avval faylni yuklang.' }),
  );
