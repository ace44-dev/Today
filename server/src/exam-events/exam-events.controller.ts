import { CurrentFilial } from '../filials/current-filial.js';
import { FilialOwned, FilialOwnedGuard } from '../filials/filial-owned.guard.js';
import type { FilialScope } from '../filials/filial-scope.js';
import { Body, Controller, Get, Param, ParseIntPipe, ParseUUIDPipe, Post, Query, Req, StreamableFile, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { createReadStream } from 'node:fs';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { RECORDING_MAX_BYTES, SpeakingRecordingsService } from './speaking-recordings.service.js';
import { JwtAuthGuard, type AuthenticatedRequest } from '../auth/guards/jwt-auth.guard.js';
import { Roles } from '../auth/roles.js';
import { CreateExamEventDto, ExamEventsService, GradeSittingDto, StartEntranceDto, SubmitSittingDto, TabletStudentLoginDto, ViolationDto } from './exam-events.service.js';

/** Guruh imtihonlari: muallif varag'ini guruhga tayinlash va planshetlarda o'tkazish. */
@ApiTags('Exam events')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, FilialOwnedGuard)
@Controller()
export class ExamEventsController {
  constructor(private readonly service: ExamEventsService, private readonly recordings: SpeakingRecordingsService) {}

  @Post('exam-events')
  @Roles('superadmin', 'examiner')
  create(@Body() dto: CreateExamEventDto, @Req() request: AuthenticatedRequest, @CurrentFilial() scope: FilialScope) {
    return this.service.createEvent(dto, request.user!.sub, scope);
  }

  /** Abituriyentni IELTS/CEFR qabul imtihoniga (skill varağı) qöyadi va planşetga jönatadi. */
  @Post('exam-events/entrance')
  @Roles('superadmin', 'examiner')
  startEntrance(@Body() dto: StartEntranceDto, @Req() request: AuthenticatedRequest, @CurrentFilial() scope: FilialScope) {
    return this.service.startEntrance(dto, request.user!.sub, scope);
  }

  @Get('exam-events/papers')
  @Roles('superadmin', 'examiner')
  papers() {
    return this.service.publishedPapers();
  }

  @Get('exam-events/groups')
  @Roles('superadmin', 'examiner')
  groups() {
    return this.service.groupsForExam();
  }

  @Get('exam-events')
  @Roles('superadmin', 'examiner')
  list(@CurrentFilial() scope: FilialScope, @Query('date') date?: string) {
    return this.service.listEvents(date, scope);
  }

  @Get('exam-events/:id')
  @FilialOwned('exam_events')
  @Roles('superadmin', 'examiner')
  get(@Param('id', ParseIntPipe) id: number) {
    return this.service.getEvent(id);
  }

  @Post('exam-events/:id/close')
  @FilialOwned('exam_events')
  @Roles('superadmin', 'examiner')
  close(@Param('id', ParseIntPipe) id: number) {
    return this.service.closeEvent(id);
  }

  @Post('exam-sittings/:id/start')
  @FilialOwned('exam_sittings')
  @Roles('superadmin', 'examiner')
  start(@Param('id', ParseIntPipe) id: number) {
    return this.service.startSitting(id);
  }

  @Post('exam-sittings/:id/cancel')
  @FilialOwned('exam_sittings')
  @Roles('superadmin', 'examiner')
  cancel(@Param('id', ParseIntPipe) id: number) {
    return this.service.cancelSitting(id);
  }

  @Post('exam-sittings/:id/absent')
  @FilialOwned('exam_sittings')
  @Roles('superadmin', 'examiner')
  absent(@Param('id', ParseIntPipe) id: number) {
    return this.service.markAbsent(id);
  }

  @Get('exam-sittings/:id/paper')
  @FilialOwned('exam_sittings')
  @Roles('superadmin', 'examiner', 'tablet')
  paper(@Param('id', ParseIntPipe) id: number) {
    return this.service.getPaper(id);
  }

  /** Planshet: Speaking savoliga o'quvchi javobining ovoz yozuvi (qayta yuborilsa almashadi). */
  @Post('exam-sittings/:id/speaking/:questionId')
  @FilialOwned('exam_sittings')
  @Roles('superadmin', 'tablet')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: RECORDING_MAX_BYTES, files: 1 } }))
  saveRecording(
    @Param('id', ParseIntPipe) id: number,
    @Param('questionId', ParseIntPipe) questionId: number,
    @UploadedFile() file?: Express.Multer.File,
    @Body('durationSec') durationSec?: string,
  ) {
    return this.recordings.save(id, questionId, file, durationSec);
  }

  /** Imtihonchi: o'quvchi yozuvini tinglaydi (yopiq fayl, faqat shu filial imtihonchisiga). */
  @Get('exam-sittings/:id/speaking/:questionId/audio')
  @FilialOwned('exam_sittings')
  @Roles('superadmin', 'examiner')
  async recording(@Param('id', ParseIntPipe) id: number, @Param('questionId', ParseIntPipe) questionId: number) {
    const { path, mime } = await this.recordings.locate(id, questionId);
    return new StreamableFile(createReadStream(path), { type: mime, disposition: 'inline' });
  }

  @Get('exam-sittings/:id/answers')
  @FilialOwned('exam_sittings')
  @Roles('superadmin', 'examiner')
  answers(@Param('id', ParseIntPipe) id: number) {
    return this.service.getSittingAnswers(id);
  }

  @Post('exam-sittings/:id/ai-suggest')
  @FilialOwned('exam_sittings')
  @Roles('superadmin', 'examiner')
  aiSuggest(@Param('id', ParseIntPipe) id: number) {
    return this.service.suggestGrades(id);
  }

  @Post('exam-sittings/:id/grade')
  @FilialOwned('exam_sittings')
  @Roles('superadmin', 'examiner')
  grade(@Param('id', ParseIntPipe) id: number, @Body() dto: GradeSittingDto) {
    return this.service.gradeSitting(id, dto);
  }

  @Post('exam-sittings/:id/submit')
  @FilialOwned('exam_sittings')
  @Roles('superadmin', 'examiner', 'tablet')
  submit(@Param('id', ParseIntPipe) id: number, @Body() dto: SubmitSittingDto) {
    return this.service.submit(id, dto);
  }

  @Post('exam-tablets/:id/student-login')
  @FilialOwned('exam_tablets')
  @Roles('superadmin', 'tablet')
  studentLogin(@Param('id', ParseIntPipe) id: number, @Body() dto: TabletStudentLoginDto) {
    return this.service.studentLogin(id, dto);
  }

  @Post('exam-sittings/:id/begin')
  @FilialOwned('exam_sittings')
  @Roles('superadmin', 'tablet')
  begin(@Param('id', ParseIntPipe) id: number) {
    return this.service.beginSitting(id);
  }

  @Post('exam-sittings/:id/violation')
  @FilialOwned('exam_sittings')
  @Roles('superadmin', 'tablet')
  violation(@Param('id', ParseIntPipe) id: number, @Body() dto: ViolationDto) {
    return this.service.recordViolation(id, dto);
  }

  @Get('exam-students/:studentId/results')
  @FilialOwned('student_intakes', { param: 'studentId', type: 'uuid' })
  @Roles('superadmin', 'manager', 'head_manager', 'examiner', 'head_teacher')
  studentResults(@Param('studentId', ParseUUIDPipe) studentId: string) {
    return this.service.studentResults(studentId);
  }
}
