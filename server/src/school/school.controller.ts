import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { CreateLessonPlanDto, CreateSchoolGroupDto, CreateSchoolStudentDto, CreateTeacherDto } from './dto/school.dto.js';
import { TeacherAuthGuard } from './teacher-auth.guard.js';
import { SchoolService } from './school.service.js';

type AuthRequest = Request & { user: { sub: number; role: string } };

@ApiTags('Roziy school')
@Controller('school')
export class SchoolController {
  constructor(private readonly schoolService: SchoolService) {}

  @Get('admin/bootstrap')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Get teachers, groups, and upcoming lesson plans for management' })
  adminBootstrap() {
    return this.schoolService.adminBootstrap();
  }

  @Post('admin/teachers')
  @UseGuards(JwtAuthGuard)
  createTeacher(@Body() dto: CreateTeacherDto) {
    return this.schoolService.createTeacher(dto);
  }

  @Post('admin/groups')
  @UseGuards(JwtAuthGuard)
  createGroup(@Body() dto: CreateSchoolGroupDto) {
    return this.schoolService.createGroup(dto);
  }

  @Post('admin/groups/:groupId/students')
  @UseGuards(JwtAuthGuard)
  createStudent(
    @Param('groupId', ParseIntPipe) groupId: number,
    @Body() dto: CreateSchoolStudentDto,
  ) {
    return this.schoolService.createStudent(groupId, dto);
  }

  @Post('admin/lesson-plans')
  @UseGuards(JwtAuthGuard)
  createLessonPlan(@Body() dto: CreateLessonPlanDto, @Req() request: AuthRequest) {
    return this.schoolService.createLessonPlan(dto, request.user.sub);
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
