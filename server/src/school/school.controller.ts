import { CurrentFilial } from '../filials/current-filial.js';
import type { FilialScope } from '../filials/filial-scope.js';
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Post,
  Put,
  Query,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Request } from 'express';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { CreateLessonPlanDto, CreateSchoolGroupDto, CreateSchoolStudentDto, CreateTeacherDto, PhoneReasonDto } from './dto/school.dto.js';
import { TeacherAuthGuard } from './teacher-auth.guard.js';
import { SchoolService } from './school.service.js';
import { HomeworkAiService } from './homework-ai.service.js';
import { PDF_MAX_BYTES } from '../common/pdf-text.js';
import { RateLimit, RateLimitGuard } from '../common/rate-limit.guard.js';

type AuthRequest = Request & { user: { sub: number; role: string } };

@ApiTags('Roziy school')
@Controller('school')
export class SchoolController {
  constructor(
    private readonly schoolService: SchoolService,
    private readonly homeworkAi: HomeworkAiService,
  ) {}

  @Get('admin/bootstrap')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Get teachers, groups, and upcoming lesson plans for management' })
  adminBootstrap(@CurrentFilial() scope: FilialScope) {
    return this.schoolService.adminBootstrap(scope);
  }

  @Post('admin/teachers')
  @UseGuards(JwtAuthGuard)
  createTeacher(@Body() dto: CreateTeacherDto, @CurrentFilial() scope: FilialScope) {
    return this.schoolService.createTeacher(dto, scope);
  }

  @Post('admin/groups')
  @UseGuards(JwtAuthGuard)
  createGroup(@Body() dto: CreateSchoolGroupDto, @CurrentFilial() scope: FilialScope) {
    return this.schoolService.createGroup(dto, scope);
  }

  @Post('admin/groups/:groupId/students')
  @UseGuards(JwtAuthGuard)
  createStudent(
    @Param('groupId', ParseIntPipe) groupId: number,
    @Body() dto: CreateSchoolStudentDto,
    @CurrentFilial() scope: FilialScope,
  ) {
    return this.schoolService.createStudent(groupId, dto, scope);
  }

  @Post('admin/lesson-plans')
  @UseGuards(JwtAuthGuard)
  createLessonPlan(@Body() dto: CreateLessonPlanDto, @Req() request: AuthRequest, @CurrentFilial() scope: FilialScope) {
    return this.schoolService.createLessonPlan(dto, request.user.sub, scope);
  }

  @Get('teacher/dashboard')
  @UseGuards(TeacherAuthGuard)
  teacherDashboard(@Req() request: AuthRequest) {
    return this.schoolService.teacherDashboard(request.user.sub);
  }

  @Get('teacher/groups/:groupId')
  @UseGuards(TeacherAuthGuard)
  teacherGroup(@Req() request: AuthRequest, @Param('groupId', ParseIntPipe) groupId: number) {
    return this.schoolService.teacherGroup(request.user.sub, groupId);
  }

  @Get('teacher/groups/:groupId/journal')
  @UseGuards(TeacherAuthGuard)
  lessonJournal(
    @Req() request: AuthRequest,
    @Param('groupId', ParseIntPipe) groupId: number,
    @Query('date') lessonDate: string,
  ) {
    return this.schoolService.lessonJournal(request.user.sub, groupId, lessonDate);
  }

  @Get('teacher/groups/:groupId/journal/range')
  @UseGuards(TeacherAuthGuard)
  lessonJournalRange(
    @Req() request: AuthRequest,
    @Param('groupId', ParseIntPipe) groupId: number,
    @Query('from') fromDate: string,
    @Query('to') toDate: string,
  ) {
    return this.schoolService.lessonJournalRange(request.user.sub, groupId, fromDate, toDate);
  }

  /** Uyga vazifa PDF idan vazifa matnini tayyorlaydi (AI). Hech narsa saqlamaydi: o'qituvchi tahrirlab jurnalni saqlaydi. */
  @Post('teacher/homework/analyze')
  @UseGuards(TeacherAuthGuard, RateLimitGuard)
  @RateLimit(10, 600)
  @HttpCode(200)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: PDF_MAX_BYTES, files: 1 } }))
  analyzeHomework(@UploadedFile() file: { buffer: Buffer } | undefined, @Body() body: { topic?: string }) {
    if (!file?.buffer?.length) throw new BadRequestException('PDF fayl yuborilmadi.');
    return this.homeworkAi.analyze(file.buffer, { topic: body?.topic });
  }

  /** Telefon qutisi: bugungi darsda topshirmagan o'quvchining sababi. */
  @Put('teacher/groups/:groupId/phone')
  @UseGuards(TeacherAuthGuard)
  setPhoneReason(
    @Req() request: AuthRequest,
    @Param('groupId', ParseIntPipe) groupId: number,
    @Body() dto: PhoneReasonDto,
  ) {
    return this.schoolService.setPhoneReason(request.user.sub, groupId, dto.studentId, dto.reason ?? null);
  }

  @Put('teacher/groups/:groupId/journal')
  @UseGuards(TeacherAuthGuard)
  saveLessonJournal(
    @Req() request: AuthRequest,
    @Param('groupId', ParseIntPipe) groupId: number,
    @Body() dto: import('./dto/school.dto.js').SaveLessonJournalDto,
  ) {
    return this.schoolService.saveLessonJournal(request.user.sub, groupId, dto);
  }

  @Get('teacher/students/:studentId')
  @UseGuards(TeacherAuthGuard)
  teacherStudent(@Req() request: AuthRequest, @Param('studentId', ParseIntPipe) studentId: number) {
    return this.schoolService.teacherStudent(request.user.sub, studentId);
  }
}
