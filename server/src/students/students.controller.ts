import { Body, Controller, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { ApiCreatedResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RateLimit, RateLimitGuard } from '../common/rate-limit.guard.js';
import { QabulAuthGuard } from './qabul-auth.guard.js';
import { QabulAuthService } from './qabul-auth.service.js';
import { QabulLoginDto } from './dto/qabul-login.dto.js';
import { StudentsService } from './students.service.js';
import { CreateStudentIntakeDto } from './dto/create-student-intake.dto.js';
import { CreateStudentTestResultDto } from './dto/create-student-test-result.dto.js';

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
