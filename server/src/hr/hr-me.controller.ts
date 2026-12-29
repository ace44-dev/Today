import { BadRequestException, Body, Controller, Get, HttpCode, HttpStatus, Param, ParseIntPipe, Post, Query, Req, UploadedFile, UploadedFiles, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor, FilesInterceptor } from '@nestjs/platform-express';
import { HrFaceService } from './hr-face.service.js';
import { ApiTags } from '@nestjs/swagger';
import { RateLimit, RateLimitGuard } from '../common/rate-limit.guard.js';
import { MarkBodyDto } from './dto/me.dto.js';
import { FinishTestDto, PracticeCheckDto, StartTestDto, SubmitExamDto } from './dto/test.dto.js';
import { HrPracticeService } from './hr-practice.service.js';
import { HrExamsService } from './hr-exams.service.js';
import { LeaveRequestDto } from './dto/payroll.dto.js';
import { tashkentClock } from './hr-attendance-logic.js';
import { HrPayrollService } from './hr-payroll.service.js';
import { HrTestsService } from './hr-tests.service.js';
import { HrAttendanceService } from './hr-attendance.service.js';
import { HrGuidesService } from './hr-guides.service.js';
import { HrGuideExamsService } from './hr-guide-exams.service.js';
import { QuizAnswersDto } from './dto/guide.dto.js';
import { HrMeGuard, type HrSessionRequest } from './hr-session.js';
import { RECORDING_MAX_BYTES } from '../exam-events/speaking-recordings.service.js';
import { removeSelfie, saveSelfie, SELFIE_MAX_BYTES } from './hr-selfie.storage.js';

/** Xodimning o'z davomati: faqat Telegram Mini App sessiyasi bilan (`HrMeGuard`). */
@ApiTags('HR xodim')
@UseGuards(HrMeGuard)
@Controller('hr/me')
export class HrMeController {
  constructor(
    private readonly face: HrFaceService,
    private readonly attendance: HrAttendanceService,
    private readonly tests: HrTestsService,
    private readonly payroll: HrPayrollService,
    private readonly practice: HrPracticeService,
    private readonly exams: HrExamsService,
    private readonly guides: HrGuidesService,
    private readonly guideExams: HrGuideExamsService,
  ) {}

  /** Yo'riqnoma (onlayn kurslar): xodimga tegishli kurslar, necha darsi tugagani va imtihoni. */
  @Get('guides')
  guideList(@Req() request: HrSessionRequest) {
    return this.guides.forEmployee(request.hrEmployeeId!);
  }

  @Get('guides/:id')
  guideCourse(@Req() request: HrSessionRequest, @Param('id', ParseIntPipe) id: number) {
    return this.guides.courseForEmployee(request.hrEmployeeId!, id);
  }

  @Post('guides/lessons/:lessonId/watched')
  @HttpCode(HttpStatus.OK)
  @UseGuards(RateLimitGuard)
  @RateLimit(60, 60)
  guideWatched(@Req() request: HrSessionRequest, @Param('lessonId', ParseIntPipe) lessonId: number) {
    return this.guides.markWatched(request.hrEmployeeId!, lessonId);
  }

  @Post('guides/lessons/:lessonId/quiz')
  @HttpCode(HttpStatus.OK)
  @UseGuards(RateLimitGuard)
  @RateLimit(30, 60)
  guideQuiz(@Req() request: HrSessionRequest, @Param('lessonId', ParseIntPipe) lessonId: number, @Body() dto: QuizAnswersDto) {
    return this.guides.submitQuiz(request.hrEmployeeId!, lessonId, dto.answers);
  }

  /** Fan va til imtihonlari: tayinlanganlar, boshlash, varaq, topshirish va Speaking yozuvi. */
  @Get('exams')
  myExams(@Req() request: HrSessionRequest) { return this.exams.mine(request.hrEmployeeId!); }

  @Get('exam-practice')
  examPractice(@Req() request: HrSessionRequest) { return this.exams.practiceList(request.hrEmployeeId!); }

  @Post('exam-practice/:paperId/start')
  startExamPractice(@Req() request: HrSessionRequest, @Param('paperId', ParseIntPipe) paperId: number) { return this.exams.startPractice(request.hrEmployeeId!, paperId); }

  @Post('exams/:id/start')
  startExam(@Req() request: HrSessionRequest, @Param('id', ParseIntPipe) id: number, @Body() body: MarkBodyDto) {
    return this.exams.start(request.hrEmployeeId!, id, { lat: body.lat, lng: body.lng, accuracy: body.accuracy });
  }

  @Get('exam-attempts/:id/paper')
  examPaper(@Req() request: HrSessionRequest, @Param('id', ParseIntPipe) id: number) { return this.exams.getPaper(request.hrEmployeeId!, id); }

  @Post('exam-attempts/:id/submit')
  @HttpCode(HttpStatus.OK)
  submitExam(@Req() request: HrSessionRequest, @Param('id', ParseIntPipe) id: number, @Body() dto: SubmitExamDto) { return this.exams.submit(request.hrEmployeeId!, id, dto.answers); }

  @Post('exam-attempts/:id/speaking/:questionId')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: RECORDING_MAX_BYTES, files: 1 } }))
  examRecording(
    @Req() request: HrSessionRequest,
    @Param('id', ParseIntPipe) id: number,
    @Param('questionId', ParseIntPipe) questionId: number,
    @UploadedFile() file?: Express.Multer.File,
    @Body('durationSec') durationSec?: string,
  ) { return this.exams.saveRecording(request.hrEmployeeId!, id, questionId, file, durationSec); }

  @Get('leaves')
  leaves(@Req() request: HrSessionRequest) {
    return this.payroll.listOwn(request.hrEmployeeId!);
  }

  @Get('leave-balance')
  leaveBalance(@Req() request: HrSessionRequest) {
    return this.payroll.leaveBalance(request.hrEmployeeId!, Number(tashkentClock(new Date()).date.slice(0, 4)));
  }

  @Post('leaves')
  @UseGuards(RateLimitGuard)
  @RateLimit(10, 60)
  createLeave(@Req() request: HrSessionRequest, @Body() dto: LeaveRequestDto) {
    return this.payroll.createOwn(request.hrEmployeeId!, dto, tashkentClock(new Date()).date);
  }

  @Post('leaves/:id/cancel')
  @HttpCode(HttpStatus.OK)
  cancelLeave(@Req() request: HrSessionRequest, @Param('id', ParseIntPipe) id: number) {
    return this.payroll.cancelOwn(request.hrEmployeeId!, id);
  }

  @Get('payslip')
  payslip(@Req() request: HrSessionRequest) {
    return this.payroll.myLatest(request.hrEmployeeId!);
  }

  @Get()
  me(@Req() request: HrSessionRequest) {
    return this.attendance.me(request.hrEmployeeId!);
  }

  @Get('practice')
  practicePapers(@Req() request: HrSessionRequest) {
    return this.practice.papers(request.hrEmployeeId!);
  }

  @Post('practice/:paperId/start')
  @HttpCode(HttpStatus.OK)
  @UseGuards(RateLimitGuard)
  @RateLimit(30, 60)
  practiceStart(@Req() request: HrSessionRequest, @Param('paperId', ParseIntPipe) paperId: number) {
    return this.practice.start(request.hrEmployeeId!, paperId);
  }

  @Post('practice/:paperId/check')
  @HttpCode(HttpStatus.OK)
  @UseGuards(RateLimitGuard)
  @RateLimit(300, 60)
  practiceCheck(@Req() request: HrSessionRequest, @Param('paperId', ParseIntPipe) paperId: number, @Body() dto: PracticeCheckDto) {
    return this.practice.check(request.hrEmployeeId!, paperId, dto.qid, dto.answer);
  }

  /** Yo'riqnoma bo'yicha imtihonlar (HR belgilagan). Markazdagisi uchun joylashuv yuboriladi. */
  @Get('guide-exams')
  myGuideExams(@Req() request: HrSessionRequest) { return this.guideExams.mine(request.hrEmployeeId!); }

  @Post('guide-exams/:id/start')
  @HttpCode(HttpStatus.OK)
  @UseGuards(RateLimitGuard)
  @RateLimit(10, 60)
  startGuideExam(@Req() request: HrSessionRequest, @Param('id', ParseIntPipe) id: number, @Body() body: MarkBodyDto) {
    return this.guideExams.start(request.hrEmployeeId!, id, { lat: body.lat, lng: body.lng, accuracy: body.accuracy });
  }

  @Get('tests/due')
  testsDue(@Req() request: HrSessionRequest) {
    return this.tests.due(request.hrEmployeeId!);
  }

  @Post('tests/start')
  @HttpCode(HttpStatus.OK)
  @UseGuards(RateLimitGuard)
  @RateLimit(10, 60)
  testsStart(@Req() request: HrSessionRequest, @Body() dto: StartTestDto) {
    return this.tests.start(request.hrEmployeeId!, dto.kind);
  }

  @Post('tests/:id/finish')
  @HttpCode(HttpStatus.OK)
  testsFinish(@Req() request: HrSessionRequest, @Param('id', ParseIntPipe) id: number, @Body() dto: FinishTestDto) {
    return this.tests.finish(request.hrEmployeeId!, id, dto.answers);
  }

  @Get('month')
  month(@Req() request: HrSessionRequest, @Query('month') month?: string) {
    return this.attendance.month(request.hrEmployeeId!, month);
  }

  /** HR namuna yuklamagan bo'lsa, xodim o'zi jonli tekshiruv bilan ro'yxatdan o'tadi (1–3 kadr). */
  @Post('face')
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(RateLimitGuard)
  @RateLimit(5, 60)
  @UseInterceptors(FilesInterceptor('photos', 3, { limits: { fileSize: SELFIE_MAX_BYTES } }))
  registerFace(@Req() request: HrSessionRequest, @UploadedFiles() files: Array<{ buffer: Buffer }> | undefined) {
    return this.face.registerSelf(request.hrEmployeeId!, (files ?? []).map((f) => f.buffer));
  }

  @Post('check-in')
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(RateLimitGuard)
  @RateLimit(10, 60)
  @UseInterceptors(FileInterceptor('photo', { limits: { fileSize: SELFIE_MAX_BYTES } }))
  async checkIn(@Req() request: HrSessionRequest, @UploadedFile() file: { buffer: Buffer } | undefined, @Body() body: MarkBodyDto) {
    const photo = await saveSelfie(file?.buffer);
    try {
      return await this.attendance.checkIn(request.hrEmployeeId!, { lat: body.lat, lng: body.lng, accuracy: body.accuracy, photo, source: 'app' });
    } catch (error) {
      await removeSelfie(photo);
      throw error;
    }
  }

  @Post('check-out')
  @HttpCode(HttpStatus.OK)
  @UseGuards(RateLimitGuard)
  @RateLimit(10, 60)
  @UseInterceptors(FileInterceptor('photo', { limits: { fileSize: SELFIE_MAX_BYTES } }))
  async checkOut(@Req() request: HrSessionRequest, @UploadedFile() file: { buffer: Buffer } | undefined, @Body() body: MarkBodyDto) {
    const photo = await saveSelfie(file?.buffer);
    try {
      return await this.attendance.checkOut(request.hrEmployeeId!, { lat: body.lat, lng: body.lng, accuracy: body.accuracy, photo, source: 'app' });
    } catch (error) {
      await removeSelfie(photo);
      throw error;
    }
  }

  /** Tanaffus: selfisiz, faqat filial hududi tekşiriladi. */
  @Post('break-out')
  @HttpCode(HttpStatus.OK)
  @UseGuards(RateLimitGuard)
  @RateLimit(10, 60)
  breakOut(@Req() request: HrSessionRequest, @Body() body: MarkBodyDto) {
    return this.attendance.breakMark(request.hrEmployeeId!, 'out', { lat: body.lat, lng: body.lng, accuracy: body.accuracy, source: 'app' });
  }

  @Post('break-in')
  @HttpCode(HttpStatus.OK)
  @UseGuards(RateLimitGuard)
  @RateLimit(10, 60)
  breakIn(@Req() request: HrSessionRequest, @Body() body: MarkBodyDto) {
    return this.attendance.breakMark(request.hrEmployeeId!, 'in', { lat: body.lat, lng: body.lng, accuracy: body.accuracy, source: 'app' });
  }
}
