import { Body, Controller, Get, Param, ParseIntPipe, ParseUUIDPipe, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard, type AuthenticatedRequest } from '../auth/guards/jwt-auth.guard.js';
import { Roles } from '../auth/roles.js';
import { CreateExamEventDto, ExamEventsService, GradeSittingDto, StartEntranceDto, SubmitSittingDto, TabletStudentLoginDto, ViolationDto } from './exam-events.service.js';

/** Guruh imtihonlari: muallif varag'ini guruhga tayinlash va planshetlarda o'tkazish. */
@ApiTags('Exam events')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller()
export class ExamEventsController {
  constructor(private readonly service: ExamEventsService) {}

  @Post('exam-events')
  @Roles('superadmin', 'examiner')
  create(@Body() dto: CreateExamEventDto, @Req() request: AuthenticatedRequest) {
    return this.service.createEvent(dto, request.user!.sub);
  }

  /** Abituriyentni IELTS/CEFR qabul imtihoniga (skill varağı) qöyadi va planşetga jönatadi. */
  @Post('exam-events/entrance')
  @Roles('superadmin', 'examiner')
  startEntrance(@Body() dto: StartEntranceDto, @Req() request: AuthenticatedRequest) {
    return this.service.startEntrance(dto, request.user!.sub);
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
  list(@Query('date') date?: string) {
    return this.service.listEvents(date);
  }

  @Get('exam-events/:id')
  @Roles('superadmin', 'examiner')
  get(@Param('id', ParseIntPipe) id: number) {
    return this.service.getEvent(id);
  }

  @Post('exam-events/:id/close')
  @Roles('superadmin', 'examiner')
  close(@Param('id', ParseIntPipe) id: number) {
    return this.service.closeEvent(id);
  }

  @Post('exam-sittings/:id/start')
  @Roles('superadmin', 'examiner')
  start(@Param('id', ParseIntPipe) id: number) {
    return this.service.startSitting(id);
  }

  @Post('exam-sittings/:id/cancel')
  @Roles('superadmin', 'examiner')
  cancel(@Param('id', ParseIntPipe) id: number) {
    return this.service.cancelSitting(id);
  }

  @Post('exam-sittings/:id/absent')
  @Roles('superadmin', 'examiner')
  absent(@Param('id', ParseIntPipe) id: number) {
    return this.service.markAbsent(id);
  }

  @Get('exam-sittings/:id/paper')
  @Roles('superadmin', 'examiner', 'tablet')
  paper(@Param('id', ParseIntPipe) id: number) {
    return this.service.getPaper(id);
  }

  @Get('exam-sittings/:id/answers')
  @Roles('superadmin', 'examiner')
  answers(@Param('id', ParseIntPipe) id: number) {
    return this.service.getSittingAnswers(id);
  }

  @Post('exam-sittings/:id/grade')
  @Roles('superadmin', 'examiner')
  grade(@Param('id', ParseIntPipe) id: number, @Body() dto: GradeSittingDto) {
    return this.service.gradeSitting(id, dto);
  }

  @Post('exam-sittings/:id/submit')
  @Roles('superadmin', 'examiner', 'tablet')
  submit(@Param('id', ParseIntPipe) id: number, @Body() dto: SubmitSittingDto) {
    return this.service.submit(id, dto);
  }

  @Post('exam-tablets/:id/student-login')
  @Roles('superadmin', 'tablet')
  studentLogin(@Param('id', ParseIntPipe) id: number, @Body() dto: TabletStudentLoginDto) {
    return this.service.studentLogin(id, dto);
  }

  @Post('exam-sittings/:id/begin')
  @Roles('superadmin', 'tablet')
  begin(@Param('id', ParseIntPipe) id: number) {
    return this.service.beginSitting(id);
  }

  @Post('exam-sittings/:id/violation')
  @Roles('superadmin', 'tablet')
  violation(@Param('id', ParseIntPipe) id: number, @Body() dto: ViolationDto) {
    return this.service.recordViolation(id, dto);
  }

  @Get('exam-students/:studentId/results')
  @Roles('superadmin', 'manager', 'examiner')
  studentResults(@Param('studentId', ParseUUIDPipe) studentId: string) {
    return this.service.studentResults(studentId);
  }
}
