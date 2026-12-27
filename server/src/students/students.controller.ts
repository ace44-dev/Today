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
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '../auth/roles.js';
import {
  JwtAuthGuard,
  type AuthenticatedRequest,
} from '../auth/guards/jwt-auth.guard.js';
import { parsePage } from '../common/pagination.js';
import { RateLimit, RateLimitGuard } from '../common/rate-limit.guard.js';
import { CurrentFilial } from '../filials/current-filial.js';
import { FilialOwned, FilialOwnedGuard } from '../filials/filial-owned.guard.js';
import type { FilialScope } from '../filials/filial-scope.js';
import { CreateStudentIntakeDto } from './dto/create-student-intake.dto.js';
import { ExtractIntakeDto } from './dto/extract-intake.dto.js';
import { IntakeExtractService } from './intake-extract.service.js';
import { IMPORT_MAX_BYTES, StudentImportService } from './import/student-import.service.js';
import { ImportCommitDto } from './dto/import-commit.dto.js';
import { CreateStudentTestResultDto } from './dto/create-student-test-result.dto.js';
import { CefrResultDto, SurveyDto } from './dto/tablet-result.dto.js';
import { DataWrongDto, DealDecisionDto } from './dto/deal.dto.js';
import { StartStudentTestDto } from './dto/start-student-test.dto.js';
import { STUDENT_STATUSES, StudentsService } from './students.service.js';
import { ownerOfRequest } from '../groups/group-owner.js';
import { StudentHistoryService } from './student-history.service.js';

@ApiTags('Students')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, FilialOwnedGuard)
@FilialOwned('student_intakes', { type: 'uuid' })
@Controller('students')
export class StudentsController {
  constructor(
    private readonly studentsService: StudentsService,
    private readonly intakeExtract: IntakeExtractService,
    private readonly studentImport: StudentImportService,
    private readonly studentHistory: StudentHistoryService,
  ) {}

  // ---- Qabul (menejer) ----

  @Get()
  @Roles('superadmin', 'manager', 'head_manager', 'examiner', 'accountant', 'chief_accountant', 'head_teacher')
  @ApiOperation({ summary: 'Öquvçilar röyxati (holat va qidiruv bilan)' })
  list(
    @Query('status') status?: string,
    @Query('view') view?: string,
    @Query('q') q?: string,
    @Query('grade') grade?: string,
    @Query('subject') subject?: string,
    @Query('psych') psych?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
    @CurrentFilial() scope?: FilialScope,
    @Req() request?: AuthenticatedRequest,
  ) {
    if (status && !(STUDENT_STATUSES as string[]).includes(status)) {
      throw new BadRequestException('Notöğri holat.');
    }
    return this.studentsService.list(
      { status, view, q, grade, subject, psych, paging: parsePage(page, pageSize) },
      scope!,
      ownerOfRequest(request),
    );
  }

  @Get('stats')
  @Roles('superadmin', 'manager', 'head_manager', 'examiner')
  stats(@CurrentFilial() scope: FilialScope) {
    return this.studentsService.stats(scope);
  }

  @Post('import/preview')
  @Roles('superadmin')
  @UseGuards(RateLimitGuard)
  @RateLimit(8, 60)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: IMPORT_MAX_BYTES, files: 1 } }))
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Excel/CSV dan öquvçilar: ustunlar AI bilan moslanadi, saqlamasdan köriş' })
  importPreview(
    @UploadedFile() file: { buffer: Buffer; originalname: string } | undefined,
    @Body('mapping') mapping: string | undefined,
    @CurrentFilial() scope: FilialScope,
  ) {
    if (!file?.buffer?.length) throw new BadRequestException('Fayl yuborilmadi.');
    return this.studentImport.preview(file.buffer, file.originalname || 'oquvchilar.xlsx', scope, mapping);
  }

  @Post('import/commit')
  @Roles('superadmin')
  @UseGuards(RateLimitGuard)
  @RateLimit(8, 60)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Köriş tasdiqlangach öquvçilarni saqlaydi' })
  importCommit(@Body() dto: ImportCommitDto, @Req() request: AuthenticatedRequest, @CurrentFilial() scope: FilialScope) {
    return this.studentImport.commit(dto.rows, request.user!.sub, scope);
  }

  @Post('intake/extract')
  @Roles('superadmin', 'manager', 'head_manager')
  @UseGuards(RateLimitGuard)
  @RateLimit(20, 60)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Suhbat matnidan anketa maydonlarini ajratib beradi (AI)' })
  extractIntake(@Body() dto: ExtractIntakeDto) {
    return this.intakeExtract.extract(dto.transcript);
  }

  @Get('intake/duplicates')
  @Roles('superadmin', 'manager', 'head_manager')
  @ApiOperation({ summary: 'Şu telefon bilan oldin yozilgan öquvçilar' })
  duplicates(@CurrentFilial() scope: FilialScope, @Query('phone') phone?: string) {
    return this.studentsService.findByPhone(phone ?? '', scope);
  }

  @Post()
  @Roles('superadmin', 'manager', 'head_manager')
  @UseGuards(RateLimitGuard)
  @RateLimit(20, 60)
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Menejer öquvçini röyxatdan ötkazadi' })
  create(
    @Body() dto: CreateStudentIntakeDto,
    @Req() request: AuthenticatedRequest,
    @CurrentFilial() scope: FilialScope,
  ) {
    return this.studentsService.create(dto, request.user!.sub, scope);
  }

  /** To'liq tarix (ketganlar ro'yxatidan): sotuv, davomat va menejer izohlari, support, testlar, imtihon, to'lov. */
  @Get(':id/history')
  @Roles('superadmin', 'manager', 'head_manager')
  history(@Param('id', ParseUUIDPipe) id: string) {
    return this.studentHistory.history(id);
  }

  @Get(':id/intake-form')
  @Roles('superadmin', 'manager', 'head_manager')
  @ApiOperation({ summary: 'Anketani tahrirlaş uçun forma ma‘lumoti' })
  intakeForm(@Param('id', ParseUUIDPipe) id: string) {
    return this.studentsService.intakeForm(id);
  }

  @Patch(':id/intake')
  @Roles('superadmin', 'manager', 'head_manager')
  @ApiOperation({ summary: 'Çala anketani töldiriş (KPI yozilmaydi)' })
  updateIntake(@Param('id', ParseUUIDPipe) id: string, @Body() dto: CreateStudentIntakeDto) {
    return this.studentsService.updateIntake(id, dto);
  }

  // ---- Imtihon: navbat (examiner va menejer) ----

  @Get('exam/queue')
  @Roles('superadmin', 'manager', 'head_manager', 'examiner')
  @ApiOperation({ summary: 'Test navbati: bugungi va davom etayotgan öquvçilar' })
  examQueue(@CurrentFilial() scope: FilialScope) {
    return this.studentsService.getExamQueue(scope);
  }

  // ---- Kelishuv (moliyachi) ----

  @Get('deals')
  @Roles('superadmin', 'manager', 'head_manager', 'accountant', 'chief_accountant')
  @ApiOperation({ summary: 'Kelişuv röyxati: suhbat kutayotganlar, guruh kutayotganlar, rad etilganlar' })
  dealList(
    @Query('deal') deal?: string,
    @Query('q') q?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
    @CurrentFilial() scope?: FilialScope,
  ) {
    return this.studentsService.dealList({ deal: deal ?? 'pending', q, paging: parsePage(page, pageSize) }, scope!);
  }

  @Get('deals/counts')
  @Roles('superadmin', 'manager', 'head_manager', 'accountant', 'chief_accountant')
  dealCounts(@CurrentFilial() scope: FilialScope) {
    return this.studentsService.dealCounts(scope);
  }

  @Post(':id/deal')
  @Roles('superadmin', 'accountant', 'chief_accountant')
  @ApiOperation({ summary: 'Moliyaçi öquvçi bilan kelişdi yoki rad etdi' })
  decideDeal(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DealDecisionDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.studentsService.decideDeal(id, dto, request.user!.sub);
  }

  @Post(':id/data-wrong')
  @Roles('superadmin', 'accountant', 'chief_accountant')
  @ApiOperation({ summary: "Moliyaçi suhbatda öquvçi ma'lumoti noto'g'ri ekanini belgilaydi; menejerning anketa KPI'si qaytarib olinadi" })
  markDataWrong(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DataWrongDto,
    @Req() request: AuthenticatedRequest,
    @CurrentFilial() scope: FilialScope,
  ) {
    return this.studentsService.markDataWrong(id, dto.note, request.user!.sub, scope);
  }

  // ---- Bitta o'quvchi ----

  @Get(':id')
  @Roles('superadmin', 'manager', 'head_manager', 'examiner')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.studentsService.findOne(id);
  }

  @Get(':id/account')
  @Roles('manager', 'head_manager')
  @ApiOperation({ summary: 'Öquvçi paneli hisobi: kiriş kodi va saqlangan parol (faqat menejer)' })
  studentAccount(@Param('id', ParseUUIDPipe) id: string) {
    return this.studentsService.studentAccount(id);
  }

  @Post(':id/account/reset')
  @Roles('manager', 'head_manager')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Öquvçiga yangi parol yaratiş; parol javobda bir marta qaytadi (faqat menejer)' })
  resetStudentAccount(@Param('id', ParseUUIDPipe) id: string) {
    return this.studentsService.resetStudentAccount(id);
  }

  @Get(':id/journey')
  @Roles('superadmin', 'manager', 'head_manager', 'accountant', 'chief_accountant')
  @ApiOperation({ summary: 'Öquvçi yöli: anketadan birinçi tölovgaça qadamlar' })
  journey(@Param('id', ParseUUIDPipe) id: string) {
    return this.studentsService.journey(id);
  }

  @Get(':id/profile')
  @Roles('superadmin', 'manager', 'head_manager')
  @ApiOperation({ summary: 'Öquvçi kartasi: ma’lumot, natijalar, jurnal, tölovlar' })
  profile(@Param('id', ParseUUIDPipe) id: string, @CurrentFilial() scope: FilialScope, @Req() request: AuthenticatedRequest) {
    return this.studentsService.profile(id, scope, ownerOfRequest(request));
  }

  @Get(':id/group-suggestions')
  @Roles('superadmin', 'manager', 'head_manager')
  @ApiOperation({ summary: 'Daraja böyiça mos guruhlar' })
  groupSuggestions(@Param('id', ParseUUIDPipe) id: string) {
    return this.studentsService.groupSuggestions(id);
  }

  @Post(':id/start')
  @Roles('superadmin', 'examiner')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Öquvçi uçun testni oçiş (savollar tuziladi)' })
  startExam(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: StartStudentTestDto,
  ) {
    return this.studentsService.startExam(id, dto.subject, dto.timeLimitMin, dto.minCorrect);
  }

  @Post(':id/test-begin')
  @Roles('superadmin', 'manager', 'head_manager', 'examiner', 'tablet')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Öquvçi testni boşladi: taymer işga tuşadi' })
  beginTest(@Param('id', ParseUUIDPipe) id: string) {
    return this.studentsService.beginTest(id);
  }

  @Post(':id/test-level')
  @Roles('superadmin', 'manager', 'head_manager', 'examiner', 'tablet')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Daraja tugadi: yetarli töğri javob bölmasa test töxtatiladi' })
  checkLevel(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateStudentTestResultDto,
  ) {
    return this.studentsService.checkLevel(id, dto);
  }

  @Get(':id/test')
  @Roles('superadmin', 'manager', 'head_manager', 'examiner', 'tablet')
  @ApiOperation({ summary: 'Oçilgan test savollari (töğri javoblarsiz)' })
  getTest(@Param('id', ParseUUIDPipe) id: string) {
    return this.studentsService.getTest(id);
  }

  @Post(':id/cancel-test')
  @Roles('superadmin', 'examiner')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Davom etayotgan testni bekor qiliş' })
  cancelTest(@Param('id', ParseUUIDPipe) id: string) {
    return this.studentsService.cancelExam(id);
  }

  @Post(':id/tests')
  @Roles('superadmin', 'manager', 'head_manager', 'examiner', 'tablet')
  @ApiOperation({ summary: 'Javoblarni yuboriş (server tekşiradi)' })
  saveTestResult(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateStudentTestResultDto,
  ) {
    return this.studentsService.saveTestResult(id, dto);
  }

  @Post(':id/cefr-result')
  @Roles('superadmin', 'manager', 'head_manager', 'examiner', 'tablet')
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
  @Roles('superadmin', 'manager', 'head_manager', 'examiner', 'tablet')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Psixologik sörovnoma javoblari' })
  saveSurvey(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SurveyDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.studentsService.saveSurvey(id, dto, request.user!.role);
  }
}
