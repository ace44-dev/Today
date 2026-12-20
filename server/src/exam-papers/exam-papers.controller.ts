import { BadRequestException, Body, Controller, Delete, Get, Param, ParseIntPipe, Post, Put, Query, Req, UploadedFile, UploadedFiles, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor, FilesInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard, type AuthenticatedRequest } from '../auth/guards/jwt-auth.guard.js';
import { Roles } from '../auth/roles.js';
import { RateLimit, RateLimitGuard } from '../common/rate-limit.guard.js';
import { ExamPapersService, type PaperInput } from './exam-papers.service.js';
import { PDF_MAX_BYTES, PdfImportService } from './pdf-import.service.js';

/** Savol tuzuvchi paneli: mock / oraliq / yakuniy imtihon varaqlari (bo'limlar, skillar, savollar). */
@ApiTags('Exam papers')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Roles('superadmin', 'author')
@Controller('exam-papers')
export class ExamPapersController {
  constructor(
    private readonly papers: ExamPapersService,
    private readonly pdfImport: PdfImportService,
  ) {}

  @Get()
  list(@Query('kind') kind?: string, @Query('subject') subject?: string, @Query('status') status?: string, @Query('format') format?: string) {
    return this.papers.list({ kind, subject, status, format });
  }

  @Get(':id')
  get(@Param('id', ParseIntPipe) id: number) {
    return this.papers.get(id);
  }

  @Post()
  create(@Body() body: PaperInput, @Req() request: AuthenticatedRequest) {
    return this.papers.create(body, request.user!.sub);
  }

  /** JSON fayldan varaq(lar) import (2 MB gacha). */
  @Post('import')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 2 * 1024 * 1024 } }))
  import(@UploadedFile() file: { buffer: Buffer } | undefined, @Req() request: AuthenticatedRequest) {
    if (!file?.buffer?.length) throw new BadRequestException('Fayl yuborilmadi.');
    return this.papers.importJson(file.buffer, request.user!.sub);
  }

  /** PDF/Word/matn fayldan AI yordamida qoralama varaq (orqa fonda qayta ishlanadi, holat varaqda ko'rinadi). */
  @Post('import-pdf')
  @UseGuards(RateLimitGuard)
  @RateLimit(6, 600)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: PDF_MAX_BYTES, files: 1 } }))
  importPdf(
    @UploadedFile() file: { buffer: Buffer; originalname: string } | undefined,
    @Body() body: { title?: string; subject?: string; kind?: string; format?: string; audioUrls?: string },
    @Req() request: AuthenticatedRequest,
  ) {
    if (!file?.buffer?.length) throw new BadRequestException('PDF fayl yuborilmadi.');
    return this.pdfImport.start(file.buffer, file.originalname || 'varaq.pdf', body ?? {}, request.user!.sub);
  }

  /** Butun papka bitta varaqqa: har fayl o'z bo'limiga. `skills`, `roles` (savollar/javoblar kaliti), `audioMap` (fayl uchun audio) — fayllar tartibida. */
  @Post('import-pdfs')
  @UseGuards(RateLimitGuard)
  @RateLimit(6, 600)
  @UseInterceptors(FilesInterceptor('files', 24, { limits: { fileSize: PDF_MAX_BYTES, files: 24 } }))
  importPdfs(
    @UploadedFiles() files: Array<{ buffer: Buffer; originalname: string }> | undefined,
    @Body() body: { title?: string; subject?: string; kind?: string; format?: string; audioUrls?: string; skills?: string; roles?: string; audioMap?: string },
    @Req() request: AuthenticatedRequest,
  ) {
    const list = (files ?? []).filter((file) => file?.buffer?.length);
    if (!list.length) throw new BadRequestException('Fayl yuborilmadi.');
    return this.pdfImport.startMany(list, body ?? {}, request.user!.sub);
  }

  @Put(':id')
  replace(@Param('id', ParseIntPipe) id: number, @Body() body: PaperInput) {
    return this.papers.replace(id, body);
  }

  @Post(':id/status')
  status(@Param('id', ParseIntPipe) id: number, @Body() body: { status?: string }) {
    return this.papers.setStatus(id, body?.status);
  }

  @Post(':id/duplicate')
  duplicate(@Param('id', ParseIntPipe) id: number, @Req() request: AuthenticatedRequest) {
    return this.papers.duplicate(id, request.user!.sub);
  }

  @Delete(':id')
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.papers.remove(id);
  }
}
