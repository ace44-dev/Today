import { Body, Controller, Get, Headers, HttpCode, HttpStatus, Param, ParseIntPipe, Post, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiTags } from '@nestjs/swagger';
import { RateLimit, RateLimitGuard } from '../common/rate-limit.guard.js';
import { RECORDING_MAX_BYTES } from '../exam-events/speaking-recordings.service.js';
import { KioskLoginDto, SubmitExamDto } from './dto/test.dto.js';
import { HrExamsService } from './hr-exams.service.js';

/**
 * Ochiq (login'siz) xodim imtihon sahifasi: planşetda kod va parol bilan kiriladi, so‘ng «Boşlaş» bosiladi.
 * Kirish urinishlari cheklangan; keyingi so‘rovlar `x-exam-token` sarlavhasi bilan.
 */
@ApiTags('Xodim imtihoni (planşet)')
@Controller('public/hr-exam')
export class HrExamKioskController {
  constructor(private readonly exams: HrExamsService) {}

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @UseGuards(RateLimitGuard)
  @RateLimit(30, 60)
  login(@Body() dto: KioskLoginDto) { return this.exams.kioskLogin(dto.code, dto.password); }

  @Post('start')
  @HttpCode(HttpStatus.OK)
  start(@Headers('x-exam-token') token?: string) { return this.exams.kioskStart(token); }

  @Get('paper')
  paper(@Headers('x-exam-token') token?: string) { return this.exams.kioskPaper(token); }

  @Post('submit')
  @HttpCode(HttpStatus.OK)
  submit(@Headers('x-exam-token') token: string | undefined, @Body() dto: SubmitExamDto) { return this.exams.kioskSubmit(token, dto.answers); }

  @Post('speaking/:questionId')
  @UseGuards(RateLimitGuard)
  @RateLimit(120, 60)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: RECORDING_MAX_BYTES, files: 1 } }))
  recording(
    @Headers('x-exam-token') token: string | undefined,
    @Param('questionId', ParseIntPipe) questionId: number,
    @UploadedFile() file?: Express.Multer.File,
    @Body('durationSec') durationSec?: string,
  ) { return this.exams.kioskRecording(token, questionId, file, durationSec); }
}
