import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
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
import { RateLimit, RateLimitGuard } from '../common/rate-limit.guard.js';
import { CreateStudentIntakeDto } from './dto/create-student-intake.dto.js';
import { CreateStudentTestResultDto } from './dto/create-student-test-result.dto.js';
import { StartStudentTestDto } from './dto/start-student-test.dto.js';
import { STUDENT_STATUSES, StudentsService } from './students.service.js';

function assertTablet(tabletNumber: number) {
  if (tabletNumber < 1 || tabletNumber > 5) {
    throw new BadRequestException('Planshet raqami 1 dan 5 gacha bo‘lishi kerak.');
  }
}

@ApiTags('Students')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('students')
export class StudentsController {
  constructor(private readonly studentsService: StudentsService) {}

  // ---- Qabul (menejer) ----

  @Get()
  @Roles('admin', 'manager', 'examiner')
  @ApiOperation({ summary: 'O‘quvchilar ro‘yxati (holat va qidiruv bilan)' })
  list(@Query('status') status?: string, @Query('q') q?: string) {
    if (status && !(STUDENT_STATUSES as string[]).includes(status)) {
      throw new BadRequestException('Noto‘g‘ri holat.');
    }
    return this.studentsService.list({ status, q });
  }

  @Get('stats')
  @Roles('admin', 'manager', 'examiner')
  stats() {
    return this.studentsService.stats();
  }

  @Post()
  @Roles('admin', 'manager')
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

  // ---- Imtihon: examiner navbati va planshetlar ----

  @Get('examiner/dashboard')
  @Roles('admin', 'examiner')
  @ApiOperation({ summary: 'Examiner navbati va planshetlar holati' })
  examinerDashboard() {
    return this.studentsService.getExaminerDashboard();
  }

  /** Planshet "yurak urishi": onlayn belgisi va unga biriktirilgan o'quvchi. */
  @Get('tablets/:tabletNumber/current')
  @Roles('admin', 'examiner')
  tabletCurrent(@Param('tabletNumber', ParseIntPipe) tabletNumber: number) {
    assertTablet(tabletNumber);
    return this.studentsService.getTabletCurrent(tabletNumber);
  }

  @Get('tablets/:tabletNumber/test')
  @Roles('admin', 'examiner')
  tabletTest(@Param('tabletNumber', ParseIntPipe) tabletNumber: number) {
    assertTablet(tabletNumber);
    return this.studentsService.getTabletTest(tabletNumber);
  }

  // ---- Bitta o'quvchi ----

  @Get(':id')
  @Roles('admin', 'manager', 'examiner')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.studentsService.findOne(id);
  }

  @Get(':id/group-suggestions')
  @Roles('admin', 'manager')
  @ApiOperation({ summary: 'Daraja bo‘yicha mos guruhlar' })
  groupSuggestions(@Param('id', ParseUUIDPipe) id: string) {
    return this.studentsService.groupSuggestions(id);
  }

  @Post(':id/start')
  @Roles('admin', 'examiner')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'O‘quvchini bo‘sh onlayn planshetga biriktirish' })
  startExam(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: StartStudentTestDto,
  ) {
    return this.studentsService.startExam(id, dto.subject);
  }

  @Post(':id/tests')
  @Roles('admin', 'examiner')
  @ApiOperation({ summary: 'Planshetdan javoblarni yuborish (server tekshiradi)' })
  saveTestResult(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateStudentTestResultDto,
  ) {
    return this.studentsService.saveTestResult(id, dto);
  }
}
