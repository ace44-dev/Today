import { BadRequestException, Body, Controller, Delete, Get, Param, ParseIntPipe, Post, Put, Query, Req, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard, type AuthenticatedRequest } from '../auth/guards/jwt-auth.guard.js';
import { Roles } from '../auth/roles.js';
import { ExamPapersService, type PaperInput } from './exam-papers.service.js';

/** Savol tuzuvchi paneli: mock / oraliq / yakuniy imtihon varaqlari (bo'limlar, skillar, savollar). */
@ApiTags('Exam papers')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Roles('superadmin', 'author')
@Controller('exam-papers')
export class ExamPapersController {
  constructor(private readonly papers: ExamPapersService) {}

  @Get()
  list(@Query('kind') kind?: string, @Query('subject') subject?: string, @Query('status') status?: string) {
    return this.papers.list({ kind, subject, status });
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
