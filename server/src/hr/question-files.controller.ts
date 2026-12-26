import { BadRequestException, Controller, Get, Post, Query, Res, StreamableFile, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { Roles } from '../auth/roles.js';
import { RateLimit, RateLimitGuard } from '../common/rate-limit.guard.js';
import { PDF_MAX_BYTES } from '../common/pdf-text.js';
import { buildQuestionTemplate } from '../common/question-template.js';
import { HrTestImportService } from './hr-test-import.service.js';

/**
 * Test kiritiladigan har joy uchun umumiy fayl vositalari: "Namuna" (fanga mos Excel shablon) va "Yuklash" (Excel/PDF/Word/TXT).
 * Natija saqlanmaydi: muharrir ko'rib chiqib, o'zi saqlaydi.
 */
@ApiTags('Test fayllari')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Roles('superadmin', 'hr', 'examiner', 'author', 'head_teacher')
@Controller('tests/files')
export class QuestionFilesController {
  constructor(private readonly importer: HrTestImportService) {}

  @Get('template')
  async template(@Query('subject') subject: string | undefined, @Res({ passthrough: true }) response: Response) {
    const buffer = await buildQuestionTemplate(subject?.trim().slice(0, 60) || undefined);
    response.set({
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': 'attachment; filename="savollar-namuna.xlsx"',
      'Cache-Control': 'no-store',
    });
    return new StreamableFile(buffer);
  }

  @Post('import')
  @UseGuards(RateLimitGuard)
  @RateLimit(8, 600)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: PDF_MAX_BYTES, files: 1 } }))
  importQuestions(@UploadedFile() file: { buffer: Buffer; originalname: string } | undefined) {
    if (!file?.buffer?.length) throw new BadRequestException('Fayl yuborilmadi.');
    return this.importer.parse(file.buffer, file.originalname || 'savollar');
  }
}
