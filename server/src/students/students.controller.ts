import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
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
import { STUDENT_STATUSES, StudentsService } from './students.service.js';

@ApiTags('Students')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('students')
export class StudentsController {
  constructor(private readonly studentsService: StudentsService) {}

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

  @Post(':id/exam/start')
  @Roles('admin', 'examiner')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Examiner testni ochadi' })
  startExam(@Param('id', ParseUUIDPipe) id: string) {
    return this.studentsService.startExam(id);
  }

  @Post(':id/tests')
  @Roles('admin', 'examiner')
  @ApiOperation({ summary: 'Test natijasini saqlash' })
  saveTestResult(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateStudentTestResultDto,
  ) {
    return this.studentsService.saveTestResult(id, dto);
  }
}
