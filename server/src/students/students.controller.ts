import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '../auth/roles.js';
import {
  JwtAuthGuard,
  type AuthenticatedRequest,
} from '../auth/guards/jwt-auth.guard.js';
import { parsePage } from '../common/pagination.js';
import { RateLimit, RateLimitGuard } from '../common/rate-limit.guard.js';
import { CreateStudentIntakeDto } from './dto/create-student-intake.dto.js';
import { ExtractIntakeDto } from './dto/extract-intake.dto.js';
import { IntakeExtractService } from './intake-extract.service.js';
import { CreateStudentTestResultDto } from './dto/create-student-test-result.dto.js';
import { CefrResultDto, SurveyDto } from './dto/tablet-result.dto.js';
import { DealDecisionDto } from './dto/deal.dto.js';
import { StartStudentTestDto } from './dto/start-student-test.dto.js';
import { STUDENT_STATUSES, StudentsService } from './students.service.js';

@ApiTags('Students')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('students')
export class StudentsController {
  constructor(
    private readonly studentsService: StudentsService,
    private readonly intakeExtract: IntakeExtractService,
  ) {}

  // ---- Qabul (menejer) ----

  @Get()
  @Roles('superadmin', 'manager', 'examiner', 'accountant')
  @ApiOperation({ summary: 'O‘quvchilar ro‘yxati (holat va qidiruv bilan)' })
  list(
    @Query('status') status?: string,
    @Query('q') q?: string,
    @Query('grade') grade?: string,
    @Query('subject') subject?: string,
    @Query('psych') psych?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    if (status && !(STUDENT_STATUSES as string[]).includes(status)) {
      throw new BadRequestException('Noto‘g‘ri holat.');
    }
    return this.studentsService.list({ status, q, grade, subject, psych, paging: parsePage(page, pageSize) });
  }

  @Get('stats')
  @Roles('superadmin', 'manager', 'examiner')
  stats() {
    return this.studentsService.stats();
  }

  @Post('intake/extract')
  @Roles('superadmin', 'manager')
  @UseGuards(RateLimitGuard)
  @RateLimit(20, 60)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Suhbat matnidan anketa maydonlarini ajratib beradi (AI)' })
  extractIntake(@Body() dto: ExtractIntakeDto) {
    return this.intakeExtract.extract(dto.transcript);
  }

  @Get('intake/duplicates')
  @Roles('superadmin', 'manager')
  @ApiOperation({ summary: 'Shu telefon bilan oldin yozilgan o‘quvchilar' })
  duplicates(@Query('phone') phone?: string) {
    return this.studentsService.findByPhone(phone ?? '');
  }

  @Post()
  @Roles('superadmin', 'manager')
  @UseGuards(RateLimitGuard)
  @RateLimit(20, 60)
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Menejer o‘quvchini ro‘yxatdan o‘tkazadi' })
  create(
    @Body() dto: CreateStudentIntakeDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.studentsService.create(dto, request.user!.sub);
  }

  @Get(':id/intake-form')
  @Roles('superadmin', 'manager')
  @ApiOperation({ summary: 'Anketani tahrirlash uchun forma ma‘lumoti' })
  intakeForm(@Param('id', ParseUUIDPipe) id: string) {
    return this.studentsService.intakeForm(id);
  }

  @Patch(':id/intake')
  @Roles('superadmin', 'manager')
  @ApiOperation({ summary: 'Chala anketani to‘ldirish (KPI yozilmaydi)' })
  updateIntake(@Param('id', ParseUUIDPipe) id: string, @Body() dto: CreateStudentIntakeDto) {
    return this.studentsService.updateIntake(id, dto);
  }

  // ---- Imtihon: navbat (examiner va menejer) ----

  @Get('exam/queue')
  @Roles('superadmin', 'manager', 'examiner')
  @ApiOperation({ summary: 'Test navbati: bugungi va davom etayotgan o‘quvchilar' })
  examQueue() {
    return this.studentsService.getExamQueue();
  }

  // ---- Kelishuv (moliyachi) ----

  @Get('deals')
  @Roles('superadmin', 'manager', 'accountant')
  @ApiOperation({ summary: 'Kelishuv ro‘yxati: suhbat kutayotganlar, guruh kutayotganlar, rad etilganlar' })
  dealList(
    @Query('deal') deal?: string,
    @Query('q') q?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    return this.studentsService.dealList({ deal: deal ?? 'pending', q, paging: parsePage(page, pageSize) });
  }

  @Get('deals/counts')
  @Roles('superadmin', 'manager', 'accountant')
  dealCounts() {
    return this.studentsService.dealCounts();
  }

  @Post(':id/deal')
  @Roles('superadmin', 'accountant')
  @ApiOperation({ summary: 'Moliyachi o‘quvchi bilan kelishdi yoki rad etdi' })
  decideDeal(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DealDecisionDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.studentsService.decideDeal(id, dto, request.user!.sub);
  }

  // ---- Bitta o'quvchi ----

  @Get(':id')
  @Roles('superadmin', 'manager', 'examiner')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.studentsService.findOne(id);
  }

  @Get(':id/account')
  @Roles('manager')
  @ApiOperation({ summary: 'O‘quvchi paneli hisobi: kirish kodi bor-yo‘qligi (faqat menejer)' })
  studentAccount(@Param('id', ParseUUIDPipe) id: string) {
    return this.studentsService.studentAccount(id);
  }

  @Post(':id/account/reset')
  @Roles('manager')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'O‘quvchiga yangi parol yaratish; parol javobda bir marta qaytadi (faqat menejer)' })
  resetStudentAccount(@Param('id', ParseUUIDPipe) id: string) {
    return this.studentsService.resetStudentAccount(id);
  }

  @Get(':id/journey')
  @Roles('superadmin', 'manager', 'accountant')
  @ApiOperation({ summary: 'O‘quvchi yo‘li: anketadan birinchi to‘lovgacha qadamlar' })
  journey(@Param('id', ParseUUIDPipe) id: string) {
    return this.studentsService.journey(id);
  }

  @Get(':id/profile')
  @Roles('superadmin', 'manager')
  @ApiOperation({ summary: 'O‘quvchi kartasi: ma’lumot, natijalar, jurnal, to‘lovlar' })
  profile(@Param('id', ParseUUIDPipe) id: string) {
    return this.studentsService.profile(id);
  }

  @Get(':id/group-suggestions')
  @Roles('superadmin', 'manager')
  @ApiOperation({ summary: 'Daraja bo‘yicha mos guruhlar' })
  groupSuggestions(@Param('id', ParseUUIDPipe) id: string) {
    return this.studentsService.groupSuggestions(id);
  }

  @Post(':id/start')
  @Roles('superadmin', 'examiner')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'O‘quvchi uchun testni ochish (savollar tuziladi)' })
  startExam(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: StartStudentTestDto,
  ) {
    return this.studentsService.startExam(id, dto.subject, dto.timeLimitMin, dto.minCorrect);
  }

  @Post(':id/test-begin')
  @Roles('superadmin', 'manager', 'examiner', 'tablet')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'O‘quvchi testni boshladi: taymer ishga tushadi' })
  beginTest(@Param('id', ParseUUIDPipe) id: string) {
    return this.studentsService.beginTest(id);
  }

  @Post(':id/test-level')
  @Roles('superadmin', 'manager', 'examiner', 'tablet')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Daraja tugadi: yetarli to‘g‘ri javob bo‘lmasa test to‘xtatiladi' })
  checkLevel(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateStudentTestResultDto,
  ) {
    return this.studentsService.checkLevel(id, dto);
  }

  @Get(':id/test')
  @Roles('superadmin', 'manager', 'examiner', 'tablet')
  @ApiOperation({ summary: 'Ochilgan test savollari (to‘g‘ri javoblarsiz)' })
  getTest(@Param('id', ParseUUIDPipe) id: string) {
    return this.studentsService.getTest(id);
  }

  @Post(':id/cancel-test')
  @Roles('superadmin', 'examiner')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Davom etayotgan testni bekor qilish' })
  cancelTest(@Param('id', ParseUUIDPipe) id: string) {
    return this.studentsService.cancelExam(id);
  }

  @Post(':id/tests')
  @Roles('superadmin', 'manager', 'examiner', 'tablet')
  @ApiOperation({ summary: 'Javoblarni yuborish (server tekshiradi)' })
  saveTestResult(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateStudentTestResultDto,
  ) {
    return this.studentsService.saveTestResult(id, dto);
  }

  @Post(':id/cefr-result')
  @Roles('superadmin', 'manager', 'examiner', 'tablet')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'CEFR skill testi natijasi (tasdiqlanganlik serverda hisoblanadi)' })
  saveCefrResult(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CefrResultDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.studentsService.saveCefrResult(id, dto, request.user!.role);
  }

  @Post(':id/survey')
  @Roles('superadmin', 'manager', 'examiner', 'tablet')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Psixologik so‘rovnoma javoblari' })
  saveSurvey(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SurveyDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.studentsService.saveSurvey(id, dto, request.user!.role);
  }
}
