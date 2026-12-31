import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard, type AuthenticatedRequest } from '../auth/guards/jwt-auth.guard.js';
import { Roles } from '../auth/roles.js';
import { CurrentFilial } from '../filials/current-filial.js';
import type { FilialScope } from '../filials/filial-scope.js';
import { AttendanceDto, LeaveDto, PayoutDto, ProjectDto, ProjectPaymentDto, ProjectStudentDto, UpdateProjectStudentDto, VoidDto } from './projects.dto.js';
import { ProjectsService } from './projects.service.js';

// O'quvchi va davomat — menejer; pul (to'lov, sverka, o'qituvchi ulushi) — moliyachi; shartlar — Yoshulli.
const MANAGE = ['manager', 'head_manager', 'superadmin'] as const;
const MONEY = ['accountant', 'chief_accountant', 'superadmin'] as const;
const VIEW = ['manager', 'head_manager', 'accountant', 'chief_accountant', 'superadmin'] as const;

/** Davlat loyihalari (2+6, UzEdu, Vaucher): oddiy kurslardan alohida hisob. */
@ApiTags('Projects')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('projects')
export class ProjectsController {
  constructor(private readonly service: ProjectsService) {}

  @Get() @Roles(...VIEW, 'teacher')
  list() { return this.service.listProjects(); }

  @Post() @Roles('superadmin')
  create(@Body() dto: ProjectDto) { return this.service.saveProject(dto); }

  @Patch(':id') @Roles('superadmin')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: ProjectDto) { return this.service.saveProject(dto, id); }

  @Get('teachers') @Roles(...VIEW)
  teachers(@CurrentFilial() scope: FilialScope) { return this.service.teachers(scope); }

  @Get('students') @Roles(...VIEW)
  students(@CurrentFilial() scope: FilialScope, @Query('projectId') projectId?: string, @Query('status') status?: string, @Query('q') q?: string) {
    return this.service.listStudents(scope, { projectId: projectId ? Number(projectId) || undefined : undefined, status, q });
  }

  /** Loyihaga o'tkazish uchun markazdagi o'quvchilar (oddiy guruhda o'qiyotganlar). */
  @Get('candidates') @Roles(...MANAGE)
  candidates(@CurrentFilial() scope: FilialScope, @Query('q') q?: string) {
    return this.service.candidates(scope, q ?? '');
  }

  @Post('students') @Roles(...MANAGE)
  createStudent(@Body() dto: ProjectStudentDto, @Req() req: AuthenticatedRequest, @CurrentFilial() scope: FilialScope) {
    return this.service.createStudent(dto, req.user!.sub, scope);
  }

  @Get('students/:id') @Roles(...VIEW)
  student(@Param('id', ParseIntPipe) id: number, @CurrentFilial() scope: FilialScope) { return this.service.studentDetail(id, scope); }

  @Patch('students/:id') @Roles(...MANAGE)
  updateStudent(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateProjectStudentDto, @CurrentFilial() scope: FilialScope) {
    return this.service.updateStudent(id, dto, scope);
  }

  @Post('students/:id/leave') @Roles(...MANAGE)
  leave(@Param('id', ParseIntPipe) id: number, @Body() dto: LeaveDto, @CurrentFilial() scope: FilialScope) { return this.service.leave(id, dto, scope); }

  @Post('students/:id/restore') @Roles(...MANAGE)
  restore(@Param('id', ParseIntPipe) id: number, @CurrentFilial() scope: FilialScope) { return this.service.restore(id, scope); }

  @Get('attendance') @Roles(...VIEW)
  attendance(@CurrentFilial() scope: FilialScope, @Query('day') day?: string, @Query('projectId') projectId?: string) {
    return this.service.attendanceDay(scope, this.service.assertDay(day), projectId ? Number(projectId) || undefined : undefined);
  }

  /** Jurnalda yo'q kunlar uchun qo'lda davomat: faqat menejer (Yoshulli davomat olmaydi). */
  @Put('attendance') @Roles('manager', 'head_manager')
  mark(@Body() dto: AttendanceDto, @Req() req: AuthenticatedRequest, @CurrentFilial() scope: FilialScope) {
    return this.service.markAttendance(dto, req.user!.sub, scope);
  }

  @Post('payments') @Roles(...MONEY)
  pay(@Body() dto: ProjectPaymentDto, @Req() req: AuthenticatedRequest, @CurrentFilial() scope: FilialScope) {
    return this.service.addPayment(dto, req.user!.sub, scope);
  }

  @Post('payments/:id/void') @Roles(...MONEY)
  voidPayment(@Param('id', ParseIntPipe) id: number, @Body() dto: VoidDto, @Req() req: AuthenticatedRequest, @CurrentFilial() scope: FilialScope) {
    return this.service.voidPayment(id, dto.reason, req.user!.sub, scope);
  }

  @Get('sverka') @Roles(...MONEY)
  sverka(@CurrentFilial() scope: FilialScope, @Query('month') month?: string, @Query('projectId') projectId?: string) {
    return this.service.sverka(scope, this.service.assertMonth(month), projectId ? Number(projectId) || undefined : undefined);
  }

  @Get('summary') @Roles(...MONEY)
  summary(@CurrentFilial() scope: FilialScope, @Query('month') month?: string) { return this.service.summary(scope, this.service.assertMonth(month)); }

  @Get('teacher-earnings') @Roles(...MONEY)
  earnings(@CurrentFilial() scope: FilialScope, @Query('month') month?: string) { return this.service.teacherEarnings(scope, this.service.assertMonth(month)); }

  @Post('teacher-payouts') @Roles(...MONEY)
  payout(@Body() dto: PayoutDto, @Req() req: AuthenticatedRequest, @CurrentFilial() scope: FilialScope) { return this.service.payout(dto, req.user!.sub, scope); }

  @Get('me/earnings') @Roles('teacher')
  mine(@Req() req: AuthenticatedRequest, @Query('month') month?: string) { return this.service.myEarnings(req.user!.sub, this.service.assertMonth(month)); }
}
