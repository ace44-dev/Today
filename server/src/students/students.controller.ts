import { BadRequestException, Body, Controller, Get, HttpCode, HttpStatus, Param, ParseIntPipe, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { ApiCreatedResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RateLimit, RateLimitGuard } from '../common/rate-limit.guard.js';
import { QabulAuthGuard } from './qabul-auth.guard.js';
import { QabulAuthService } from './qabul-auth.service.js';
import { QabulLoginDto } from './dto/qabul-login.dto.js';
import { StudentsService } from './students.service.js';
import { CreateStudentIntakeDto } from './dto/create-student-intake.dto.js';
import { CreateStudentTestResultDto } from './dto/create-student-test-result.dto.js';
import { StartStudentTestDto } from './dto/start-student-test.dto.js';

@ApiTags('Student intake')
@Controller('students')
export class StudentsController {
  constructor(
    private readonly studentsService: StudentsService,
    private readonly qabulAuthService: QabulAuthService,
  ) {}

  @Post('login')
  @UseGuards(RateLimitGuard)
  @RateLimit(8, 60)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Sign in to the Qabul module' })
  login(@Body() dto: QabulLoginDto) {
    return this.qabulAuthService.login(dto);
  }

  @Post()
  @UseGuards(QabulAuthGuard)
  @UseGuards(RateLimitGuard)
  @RateLimit(5, 60)
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create an intake interview record' })
  @ApiCreatedResponse({ description: 'Student intake saved' })
  create(@Body() dto: CreateStudentIntakeDto) {
    return this.studentsService.create(dto);
  }

  @Get('examiner/dashboard')
  @UseGuards(QabulAuthGuard)
  @ApiOperation({ summary: 'Get the examiner queue and tablet availability' })
  examinerDashboard() {
    return this.studentsService.getExaminerDashboard();
  }

  @Get('tablets/:tabletNumber/current')
  @UseGuards(QabulAuthGuard)
  @ApiOperation({ summary: 'Heartbeat and fetch the active exam for a tablet' })
  tabletCurrent(@Param('tabletNumber', ParseIntPipe) tabletNumber: number) {
    if (tabletNumber < 1 || tabletNumber > 5) {
      throw new BadRequestException('Tablet number must be between 1 and 5.');
    }
    return this.studentsService.getTabletCurrent(tabletNumber);
  }

  @Get('tablets/:tabletNumber/test')
  @UseGuards(QabulAuthGuard)
  @ApiOperation({ summary: 'Fetch the active exam questions for a tablet' })
  tabletTest(@Param('tabletNumber', ParseIntPipe) tabletNumber: number) {
    if (tabletNumber < 1 || tabletNumber > 5) {
      throw new BadRequestException('Tablet number must be between 1 and 5.');
    }
    return this.studentsService.getTabletTest(tabletNumber);
  }

  @Post(':id/start')
  @UseGuards(QabulAuthGuard)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Assign a waiting student to an available exam tablet' })
  startExam(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: StartStudentTestDto,
  ) {
    return this.studentsService.startExam(id, dto.subject);
  }

  @Post(':id/tests')
  @UseGuards(QabulAuthGuard)
  @ApiOperation({ summary: 'Save a student placement test result' })
  saveTestResult(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateStudentTestResultDto,
  ) {
    return this.studentsService.saveTestResult(id, dto);
  }
}
