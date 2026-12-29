import { CurrentFilial } from '../filials/current-filial.js';
import { FilialOwned, FilialOwnedGuard } from '../filials/filial-owned.guard.js';
import type { FilialScope } from '../filials/filial-scope.js';
import { Body, Controller, Get, Param, ParseIntPipe, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard, type AuthenticatedRequest } from '../auth/guards/jwt-auth.guard.js';
import { Roles } from '../auth/roles.js';
import { AssignMakeupDto, CompleteMakeupDto, ConfirmMakeupDto, RetakeDoneDto, ScheduleMakeupDto, TakeMakeupDto, UpdateMakeupSettingsDto } from './makeups.dto.js';
import { StudentAuthGuard, type StudentRequestUser } from '../student/student-auth.guard.js';
import type { Request } from 'express';
import { MakeupsService } from './makeups.service.js';

const ID = new ParseIntPipe();

@ApiTags('Makeups')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, FilialOwnedGuard)
@Controller('makeups')
export class MakeupsController {
  constructor(private readonly makeups: MakeupsService) {}

  @Get()
  @Roles('superadmin', 'manager', 'head_manager', 'support_teacher', 'head_teacher')
  list(@Req() request: AuthenticatedRequest, @CurrentFilial() scope: FilialScope, @Query('status') status?: string) {
    return this.makeups.list(request.user!, status, scope);
  }

  @Get('support-teachers')
  @Roles('superadmin', 'manager', 'head_manager', 'head_teacher')
  supportTeachers(@CurrentFilial() scope: FilialScope) {
    return this.makeups.supportTeachers(scope);
  }

  @Get('pay')
  @Roles('superadmin', 'manager', 'head_manager', 'teacher', 'support_teacher', 'head_teacher')
  pay(@Req() request: AuthenticatedRequest, @CurrentFilial() scope: FilialScope, @Query('period') period?: string) {
    return this.makeups.pay(request.user!, scope, period);
  }

  @Get('settings')
  @Roles('superadmin', 'manager', 'head_manager', 'teacher', 'support_teacher', 'head_teacher')
  settings() {
    return this.makeups.getSettings();
  }

  @Put('settings')
  @Roles('superadmin')
  updateSettings(@Body() dto: UpdateMakeupSettingsDto) {
    return this.makeups.updateSettings(dto);
  }

  @Post(':id/take')
  @FilialOwned('makeup_lessons')
  @Roles('support_teacher')
  take(@Param('id', ID) id: number, @Body() dto: TakeMakeupDto, @Req() request: AuthenticatedRequest) {
    return this.makeups.take(id, request.user!, dto);
  }

  @Post(':id/schedule')
  @FilialOwned('makeup_lessons')
  @Roles('superadmin', 'manager', 'head_manager', 'support_teacher', 'head_teacher')
  reschedule(@Param('id', ID) id: number, @Body() dto: ScheduleMakeupDto, @Req() request: AuthenticatedRequest) {
    return this.makeups.reschedule(id, request.user!, dto);
  }

  /** O'quvchi kelmadi: "Boraman" degan bo'lsa jeton ayriladi, dars navbatga qaytadi. */
  @Post(':id/no-show')
  @FilialOwned('makeup_lessons')
  @Roles('superadmin', 'manager', 'head_manager', 'support_teacher', 'head_teacher')
  noShow(@Param('id', ID) id: number, @Req() request: AuthenticatedRequest) {
    return this.makeups.noShow(id, request.user!);
  }

  @Get('cabins')
  @Roles('superadmin', 'manager', 'head_manager', 'support_teacher', 'head_teacher')
  cabins(@CurrentFilial() scope: FilialScope, @Query('date') date?: string) {
    return this.makeups.cabins(scope, date);
  }

  @Post(':id/assign')
  @FilialOwned('makeup_lessons')
  @Roles('superadmin', 'manager', 'head_manager', 'head_teacher')
  assign(@Param('id', ID) id: number, @Body() dto: AssignMakeupDto, @CurrentFilial() scope: FilialScope) {
    return this.makeups.assign(id, dto, scope);
  }

  @Post(':id/release')
  @FilialOwned('makeup_lessons')
  @Roles('superadmin', 'manager', 'head_manager', 'support_teacher', 'head_teacher')
  release(@Param('id', ID) id: number, @Req() request: AuthenticatedRequest) {
    return this.makeups.release(id, request.user!);
  }

  @Post(':id/complete')
  @FilialOwned('makeup_lessons')
  @Roles('superadmin', 'support_teacher')
  complete(@Param('id', ID) id: number, @Body() dto: CompleteMakeupDto, @Req() request: AuthenticatedRequest) {
    return this.makeups.complete(id, dto, request.user!);
  }

  @Get('retakes/mine')
  @Roles('teacher')
  myRetakes(@Req() request: AuthenticatedRequest) {
    return this.makeups.teacherRetakes(request.user!);
  }

  @Post(':id/retake-done')
  @FilialOwned('makeup_lessons')
  @Roles('teacher', 'superadmin')
  retakeDone(@Param('id', ID) id: number, @Body() dto: RetakeDoneDto, @Req() request: AuthenticatedRequest) {
    return this.makeups.teacherRetakeDone(id, dto.note ?? '', request.user!, dto.online === true, dto.meetLink);
  }

  @Post(':id/to-support')
  @FilialOwned('makeup_lessons')
  // Test qayta o'tishini o'qituvchi o'zi o'tadi: supportga faqat Yoshulli o'tkaza oladi.
  @Roles('superadmin')
  toSupport(@Param('id', ID) id: number, @Req() request: AuthenticatedRequest) {
    return this.makeups.teacherRetakeToSupport(id, request.user!);
  }

  @Post(':id/cancel')
  @FilialOwned('makeup_lessons')
  @Roles('superadmin', 'manager', 'head_manager', 'head_teacher')
  cancel(@Param('id', ID) id: number) {
    return this.makeups.cancel(id);
  }
}

type StudentRequest = Request & { user?: StudentRequestUser };

/** O'quvchi kabineti: support darsini tasdiqlash. */
@ApiTags('Student')
@Controller('student/support-lessons')
@UseGuards(StudentAuthGuard)
export class StudentMakeupsController {
  constructor(private readonly makeups: MakeupsService) {}

  @Get()
  list(@Req() request: StudentRequest) {
    return this.makeups.studentLessons(request.user!.sub);
  }

  @Post(':id/confirm')
  confirm(@Req() request: StudentRequest, @Param('id', ID) id: number, @Body() dto: ConfirmMakeupDto) {
    return this.makeups.confirmByStudent(request.user!.sub, id, dto.answer);
  }
}
