import { BadRequestException, Body, Controller, Delete, Get, Param, ParseIntPipe, Post, Put, Query, Req, UploadedFile, UploadedFiles, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor, FilesInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { NotFoundException } from '@nestjs/common';
import { JwtAuthGuard, type AuthenticatedRequest } from '../auth/guards/jwt-auth.guard.js';
import { Roles } from '../auth/roles.js';
import { RateLimit, RateLimitGuard } from '../common/rate-limit.guard.js';
import { ExamPapersService, type PaperAudience, type PaperInput } from './exam-papers.service.js';
import { PDF_MAX_BYTES, PdfImportService } from './pdf-import.service.js';

/**
 * Savol tuzuvchi paneli: mock / oraliq / yakuniy imtihon varaqlari (bo'limlar, skillar, savollar).
 * HR faqat o'qiydi (xodim imtihonlari savol tuzuvchi varaqlaridan olinadi), yozish faqat muallif va Yoshullida.
 */
@ApiTags('Exam papers')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Roles('superadmin', 'author', 'hr')
@Controller('exam-papers')
export class ExamPapersController {
  constructor(
    private readonly papers: ExamPapersService,
    private readonly pdfImport: PdfImportService,
  ) {}

  /** Qaysi varaqlar bilan ishlash mumkin: HR va imtihonchi faqat xodim varaqlari, muallif faqat o'quvchi varaqlari, superadmin ikkalasi (so'rovda `audience`). */
  private audienceFor(request: AuthenticatedRequest, requested?: string): PaperAudience {
    const role = request.user!.role;
    if (role === 'hr') return 'staff';
    if (role === 'author') return 'student';
    return requested === 'staff' ? 'staff' : 'student';
  }

  /** Mavjud varaq shu foydalanuvchi uchun ochiq bo'lishi shart; aks holda 404 (boshqa auditoriya varag'ini bilib bo'lmaydi). */
  private async guard(request: AuthenticatedRequest, id: number) {
    const role = request.user!.role;
    if (role === 'superadmin' || role === 'hr') { await this.papers.audienceOf(id); return; }
    if ((await this.papers.audienceOf(id)) !== this.audienceFor(request)) throw new NotFoundException('Imtihon varaği topilmadi.');
  }

  @Get()
  list(@Req() request: AuthenticatedRequest, @Query('kind') kind?: string, @Query('subject') subject?: string, @Query('status') status?: string, @Query('format') format?: string, @Query('audience') audience?: string) {
    // HR varaq tuzmaydi: savol tuzuvchi va avvalgi xodim varaqlaridan faqat nashr qilinganlarini ko'radi.
    if (request.user!.role === 'hr') return this.papers.list({ kind, subject, status: 'published', format, audience: 'all' });
    return this.papers.list({ kind, subject, status, format, audience: this.audienceFor(request, audience) });
  }

  @Get(':id')
  async get(@Param('id', ParseIntPipe) id: number, @Req() request: AuthenticatedRequest) {
    await this.guard(request, id);
    return this.papers.get(id);
  }

  @Roles('superadmin', 'author')
  @Post()
  create(@Body() body: PaperInput, @Req() request: AuthenticatedRequest) {
    return this.papers.create({ ...body, audience: this.audienceFor(request, body?.audience) }, request.user!.sub);
  }

  /** JSON fayldan varaq(lar) import (2 MB gacha). */
  @Roles('superadmin', 'author')
  @Post('import')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 2 * 1024 * 1024 } }))
  import(@UploadedFile() file: { buffer: Buffer } | undefined, @Req() request: AuthenticatedRequest, @Body() body?: { audience?: string }) {
    if (!file?.buffer?.length) throw new BadRequestException('Fayl yuborilmadi.');
    return this.papers.importJson(file.buffer, request.user!.sub, this.audienceFor(request, body?.audience));
  }

  /** PDF/Word/matn fayldan AI yordamida qoralama varaq (orqa fonda qayta ishlanadi, holat varaqda ko'rinadi). */
  @Roles('superadmin', 'author')
  @Post('import-pdf')
  @UseGuards(RateLimitGuard)
  @RateLimit(6, 600)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: PDF_MAX_BYTES, files: 1 } }))
  importPdf(
    @UploadedFile() file: { buffer: Buffer; originalname: string } | undefined,
    @Body() body: { title?: string; subject?: string; kind?: string; format?: string; audioUrls?: string; audience?: string },
    @Req() request: AuthenticatedRequest,
  ) {
    if (!file?.buffer?.length) throw new BadRequestException('PDF fayl yuborilmadi.');
    return this.pdfImport.start(file.buffer, file.originalname || 'varaq.pdf', { ...body, audience: this.audienceFor(request, body?.audience) }, request.user!.sub);
  }

  /** Butun papka bitta varaqqa: har fayl o'z bo'limiga. `skills`, `roles` (savollar/javoblar kaliti), `audioMap` (fayl uchun audio) — fayllar tartibida. */
  @Roles('superadmin', 'author')
  @Post('import-pdfs')
  @UseGuards(RateLimitGuard)
  @RateLimit(6, 600)
  @UseInterceptors(FilesInterceptor('files', 24, { limits: { fileSize: PDF_MAX_BYTES, files: 24 } }))
  importPdfs(
    @UploadedFiles() files: Array<{ buffer: Buffer; originalname: string }> | undefined,
    @Body() body: { title?: string; subject?: string; kind?: string; format?: string; audioUrls?: string; skills?: string; roles?: string; audioMap?: string; audience?: string },
    @Req() request: AuthenticatedRequest,
  ) {
    const list = (files ?? []).filter((file) => file?.buffer?.length);
    if (!list.length) throw new BadRequestException('Fayl yuborilmadi.');
    return this.pdfImport.startMany(list, { ...body, audience: this.audienceFor(request, body?.audience) }, request.user!.sub);
  }

  @Roles('superadmin', 'author')
  @Put(':id')
  async replace(@Param('id', ParseIntPipe) id: number, @Body() body: PaperInput, @Req() request: AuthenticatedRequest) {
    await this.guard(request, id);
    return this.papers.replace(id, body);
  }

  @Roles('superadmin', 'author')
  @Post(':id/status')
  async status(@Param('id', ParseIntPipe) id: number, @Body() body: { status?: string }, @Req() request: AuthenticatedRequest) {
    await this.guard(request, id);
    return this.papers.setStatus(id, body?.status);
  }

  @Roles('superadmin', 'author')
  @Post(':id/duplicate')
  async duplicate(@Param('id', ParseIntPipe) id: number, @Req() request: AuthenticatedRequest) {
    await this.guard(request, id);
    return this.papers.duplicate(id, request.user!.sub);
  }

  @Roles('superadmin', 'author')
  @Delete(':id')
  async remove(@Param('id', ParseIntPipe) id: number, @Req() request: AuthenticatedRequest) {
    await this.guard(request, id);
    return this.papers.remove(id);
  }
}
