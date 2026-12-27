import { BadRequestException, Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseIntPipe, Patch, Post, Put, Query, Req, StreamableFile, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { createReadStream } from 'node:fs';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard, type AuthenticatedRequest } from '../auth/guards/jwt-auth.guard.js';
import { Roles } from '../auth/roles.js';
import { CurrentFilial } from '../filials/current-filial.js';
import type { FilialScope } from '../filials/filial-scope.js';
import { AssignExamDto, AssignRandomExamDto, GradeExamDto, AssignTestDto, CreatePaperDto, GradeTestDto, ReplaceQuestionsDto, SubmitExamDto, UpdatePaperDto } from './dto/test.dto.js';
import { RECORDING_MAX_BYTES } from '../exam-events/speaking-recordings.service.js';
import { RateLimit, RateLimitGuard } from '../common/rate-limit.guard.js';
import { PDF_MAX_BYTES } from '../common/pdf-text.js';
import { HrTestImportService } from './hr-test-import.service.js';
import { HrTestPapersService } from './hr-test-papers.service.js';
import { HrTestsService } from './hr-tests.service.js';
import { HrExamsService } from './hr-exams.service.js';

const num = (value?: string) => { const n = Number(value); return Number.isInteger(n) && n > 0 ? n : undefined; };

/** HR: xodim testlari (varaqlar), savol muharriri, statistika va natijalar. */
@ApiTags('HR testlar')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Roles('superadmin', 'hr')
@Controller('hr/tests')
export class HrTestsController {
  constructor(private readonly tests: HrTestsService, private readonly papers: HrTestPapersService, private readonly importer: HrTestImportService, private readonly exams: HrExamsService) {}

  /** Fayldan savollarni o'qiydi (Excel yoki PDF/Word/TXT + AI). Saqlamaydi: muharrir ko'rib chiqib, o'zi saqlaydi. */
  @Post('import')
  @UseGuards(RateLimitGuard)
  @RateLimit(8, 600)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: PDF_MAX_BYTES, files: 1 } }))
  importQuestions(@UploadedFile() file: { buffer: Buffer; originalname: string } | undefined) {
    if (!file?.buffer?.length) throw new BadRequestException('Fayl yuborilmadi.');
    return this.importer.parse(file.buffer, file.originalname || 'savollar');
  }

  @Roles('superadmin', 'hr')
  @Get('departments')
  departments() { return this.papers.departments(); }

  @Roles('superadmin', 'hr')
  @Get('papers')
  list(@Query('departmentId') departmentId?: string, @Query('status') status?: string, @Query('purpose') purpose?: string) {
    return this.papers.list({ departmentId: num(departmentId), status: status || undefined, purpose: purpose === 'hiring' || purpose === 'periodic' ? purpose : undefined });
  }

  @Post('papers')
  @HttpCode(HttpStatus.CREATED)
  create(@Body() dto: CreatePaperDto, @Req() request: AuthenticatedRequest) { return this.papers.create(dto, request.user!.sub); }

  @Get('papers/:id')
  get(@Param('id', ParseIntPipe) id: number) { return this.papers.get(id); }

  @Patch('papers/:id')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdatePaperDto) { return this.papers.update(id, dto); }

  @Put('papers/:id/questions')
  replaceQuestions(@Param('id', ParseIntPipe) id: number, @Body() dto: ReplaceQuestionsDto, @Req() request: AuthenticatedRequest) {
    return this.papers.replaceQuestions(id, dto.questions, request.user!.sub);
  }

  @Post('papers/:id/duplicate')
  @HttpCode(HttpStatus.CREATED)
  duplicate(@Param('id', ParseIntPipe) id: number, @Req() request: AuthenticatedRequest) { return this.papers.duplicate(id, request.user!.sub); }

  @Get('papers/:id/stats')
  stats(@Param('id', ParseIntPipe) id: number) { return this.papers.stats(id); }

  @Delete('papers/:id')
  remove(@Param('id', ParseIntPipe) id: number) { return this.papers.remove(id); }

  @Roles('superadmin', 'hr')
  @Get('results')
  results(@CurrentFilial() scope: FilialScope, @Query('employeeId') employeeId?: string, @Query('limit') limit?: string) {
    return this.tests.results({ employeeId: num(employeeId), limit: num(limit) }, scope);
  }

  /** Imtihon boshlaş: tayinlash uchun xodimlar (faqat ism, bölim, filial). */
  @Roles('superadmin', 'hr')
  @Get('assignable-employees')
  assignableEmployees(@CurrentFilial() scope: FilialScope, @Query('search') search?: string) { return this.tests.assignableEmployees(scope, search); }

  @Roles('superadmin', 'hr')
  @Get('assignments')
  assignments(@CurrentFilial() scope: FilialScope) { return this.tests.assignments(scope); }

  @Roles('superadmin', 'hr')
  @Post('assignments')
  @HttpCode(HttpStatus.CREATED)
  assign(@Body() dto: AssignTestDto, @Req() request: AuthenticatedRequest, @CurrentFilial() scope: FilialScope) {
    return this.tests.assign(dto.paperId, dto.employeeIds, request.user!.sub, scope);
  }

  @Roles('superadmin', 'hr')
  @Delete('assignments/:id')
  cancelAssignment(@Param('id', ParseIntPipe) id: number, @CurrentFilial() scope: FilialScope) { return this.tests.cancelAssignment(id, scope); }

  /** Fan va til imtihonlari (savol tuzuvchi varaqlari): tayinlash. */
  @Roles('superadmin', 'hr')
  @Get('exam-papers')
  examPapers() { return this.exams.papersForAssign(); }

  @Roles('superadmin', 'hr')
  @Get('exam-subjects')
  examSubjects() { return this.exams.subjectsForAssign(); }

  @Roles('superadmin', 'hr')
  @Post('exam-assignments/random')
  @HttpCode(HttpStatus.CREATED)
  assignRandomExam(@Body() dto: AssignRandomExamDto, @Req() request: AuthenticatedRequest, @CurrentFilial() scope: FilialScope) {
    return this.exams.assignRandom(request.user!.sub, scope, dto.subject, dto.employeeIds, dto.target, dto.schedule);
  }

  @Roles('superadmin', 'hr')
  @Get('exam-rating')
  examRating(@CurrentFilial() scope: FilialScope, @Query('employeeId') employeeId?: string) {
    return this.exams.rating(scope, employeeId ? Number(employeeId) : undefined);
  }

  @Roles('superadmin', 'hr')
  @Get('exam-results')
  examResults(@CurrentFilial() scope: FilialScope, @Query('subject') subject?: string, @Query('q') q?: string) { return this.exams.results(scope, subject, q); }

  @Roles('superadmin', 'hr')
  @Get('exam-assignments')
  examAssignments(@CurrentFilial() scope: FilialScope) { return this.exams.assignments(scope); }

  @Roles('superadmin', 'hr')
  @Post('exam-assignments')
  @HttpCode(HttpStatus.CREATED)
  assignExam(@Body() dto: AssignExamDto, @Req() request: AuthenticatedRequest, @CurrentFilial() scope: FilialScope) {
    return this.exams.assign(request.user!.sub, scope, dto.paperId, dto.employeeIds);
  }

  @Roles('superadmin', 'hr')
  @Delete('exam-assignments/:id')
  cancelExamAssignment(@Param('id', ParseIntPipe) id: number, @CurrentFilial() scope: FilialScope) { return this.exams.cancel(id, scope); }

  /** Xodimning doimiy imtihon kodi va paroli (kartada ko‘rinadi); `reset` parolni yangilaydi. */
  @Get('employee-access/:employeeId')
  employeeAccess(@Param('employeeId', ParseIntPipe) employeeId: number, @CurrentFilial() scope: FilialScope) { return this.exams.employeeAccess(employeeId, scope); }

  @Post('employee-access/:employeeId/reset')
  @HttpCode(HttpStatus.OK)
  resetEmployeeAccess(@Param('employeeId', ParseIntPipe) employeeId: number, @CurrentFilial() scope: FilialScope) { return this.exams.employeeAccess(employeeId, scope, true); }

  /** Qurilmada topşirish (planşet yoki kompyuter, HR nazoratida): boşlash, varaq, topşirish va Speaking yozuvi. */
  @Post('exam-assignments/:id/start-device')
  @HttpCode(HttpStatus.OK)
  startExamOnDevice(@Param('id', ParseIntPipe) id: number, @CurrentFilial() scope: FilialScope) { return this.exams.startOnDevice(id, scope); }

  @Get('exam-device/:id/paper')
  examDevicePaper(@Param('id', ParseIntPipe) id: number, @CurrentFilial() scope: FilialScope) { return this.exams.devicePaper(id, scope); }

  @Post('exam-device/:id/submit')
  @HttpCode(HttpStatus.OK)
  examDeviceSubmit(@Param('id', ParseIntPipe) id: number, @Body() dto: SubmitExamDto, @CurrentFilial() scope: FilialScope) { return this.exams.deviceSubmit(id, scope, dto.answers); }

  @Post('exam-device/:id/speaking/:questionId')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: RECORDING_MAX_BYTES, files: 1 } }))
  examDeviceRecording(
    @Param('id', ParseIntPipe) id: number,
    @Param('questionId', ParseIntPipe) questionId: number,
    @CurrentFilial() scope: FilialScope,
    @UploadedFile() file?: Express.Multer.File,
    @Body('durationSec') durationSec?: string,
  ) { return this.exams.deviceRecording(id, questionId, scope, file, durationSec); }

  /** Fan imtihonlari: yozma va og'zaki qismlarni baholash. */
  @Roles('superadmin', 'hr')
  @Get('exam-grading')
  examGradingQueue(@CurrentFilial() scope: FilialScope) { return this.exams.gradingQueue(scope); }

  @Roles('superadmin', 'hr')
  @Get('exam-attempts/:id')
  examGradingSheet(@Param('id', ParseIntPipe) id: number, @CurrentFilial() scope: FilialScope) { return this.exams.gradingSheet(id, scope); }

  @Roles('superadmin', 'hr')
  @Post('exam-attempts/:id/ai-suggest')
  @UseGuards(RateLimitGuard)
  @RateLimit(20, 600)
  @HttpCode(HttpStatus.OK)
  examAiSuggest(@Param('id', ParseIntPipe) id: number, @CurrentFilial() scope: FilialScope) { return this.exams.suggest(id, scope); }

  @Roles('superadmin', 'hr')
  @Post('exam-attempts/:id/grade')
  @HttpCode(HttpStatus.OK)
  examGrade(@Param('id', ParseIntPipe) id: number, @Body() dto: GradeExamDto, @Req() request: AuthenticatedRequest, @CurrentFilial() scope: FilialScope) {
    return this.exams.grade(id, scope, request.user!.sub, dto.scores);
  }

  @Roles('superadmin', 'hr')
  @Get('exam-attempts/:id/recording/:questionId')
  async examRecording(@Param('id', ParseIntPipe) id: number, @Param('questionId', ParseIntPipe) questionId: number, @CurrentFilial() scope: FilialScope) {
    const { path, mime } = await this.exams.recordingFile(id, questionId, scope);
    return new StreamableFile(createReadStream(path), { type: mime, disposition: 'inline' });
  }

  @Roles('superadmin', 'hr')
  @Get('employee-exams/:employeeId')
  employeeExams(@Param('employeeId', ParseIntPipe) employeeId: number, @CurrentFilial() scope: FilialScope) { return this.exams.employeeExams(employeeId, scope); }

  /** Yozma javoblari baholanishini kutayotgan testlar. */
  @Roles('superadmin', 'hr')
  @Get('grading')
  gradingQueue(@CurrentFilial() scope: FilialScope) { return this.tests.gradingQueue(scope); }

  @Roles('superadmin', 'hr')
  @Get('grading/:id')
  gradingDetail(@Param('id', ParseIntPipe) id: number, @CurrentFilial() scope: FilialScope) { return this.tests.gradingDetail(id, scope); }

  @Roles('superadmin', 'hr')
  @Post('grading/:id')
  @HttpCode(HttpStatus.OK)
  grade(@Param('id', ParseIntPipe) id: number, @Body() dto: GradeTestDto, @Req() request: AuthenticatedRequest, @CurrentFilial() scope: FilialScope) {
    return this.tests.grade(id, dto.grades, request.user!.sub, scope);
  }
}
