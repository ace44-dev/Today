import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseIntPipe, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard, type AuthenticatedRequest } from '../auth/guards/jwt-auth.guard.js';
import { Roles } from '../auth/roles.js';
import { CurrentFilial } from '../filials/current-filial.js';
import type { FilialScope } from '../filials/filial-scope.js';
import { AssignShiftDto, FilialGeoDto, ReviewAttendanceDto, UpsertShiftDto } from './dto/attendance.dto.js';
import { HrAttendanceService } from './hr-attendance.service.js';

/** HR davomat: superadmin hamma filialni, menejer faqat o'z filialini ko'radi. Sozlamalar faqat superadmin uchun. */
@ApiTags('HR davomat')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('hr/attendance')
export class HrAttendanceController {
  constructor(private readonly attendance: HrAttendanceService) {}

  @Roles('superadmin', 'manager')
  @Get('day')
  day(@CurrentFilial() scope: FilialScope, @Query('date') date?: string, @Query('filialId') filialId?: string) {
    return this.attendance.day(date, scope, filialId ? Number(filialId) || undefined : undefined);
  }

  @Roles('superadmin', 'manager')
  @Patch(':id/review')
  review(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ReviewAttendanceDto,
    @Req() request: AuthenticatedRequest,
    @CurrentFilial() scope: FilialScope,
  ) {
    return this.attendance.review(id, dto, request.user!.sub, scope);
  }

  @Roles('superadmin', 'manager')
  @Get('shifts')
  shifts() {
    return this.attendance.listShifts();
  }

  @Roles('superadmin')
  @Post('shifts')
  createShift(@Body() dto: UpsertShiftDto) {
    return this.attendance.createShift(dto);
  }

  @Roles('superadmin')
  @Patch('shifts/:id')
  updateShift(@Param('id', ParseIntPipe) id: number, @Body() dto: UpsertShiftDto) {
    return this.attendance.updateShift(id, dto);
  }

  @Roles('superadmin')
  @Patch('employees/:id/shift')
  assignShift(@Param('id', ParseIntPipe) id: number, @Body() dto: AssignShiftDto, @CurrentFilial() scope: FilialScope) {
    return this.attendance.assignShift(id, dto.shiftId, scope);
  }

  @Roles('superadmin')
  @Get('filial-geo')
  filialGeo() {
    return this.attendance.listFilialGeo();
  }

  @Roles('superadmin')
  @Patch('filial-geo/:id')
  setFilialGeo(@Param('id', ParseIntPipe) id: number, @Body() dto: FilialGeoDto) {
    return this.attendance.setFilialGeo(id, dto);
  }

  /** Qo'lda belgilash (HR): xodimning telefoni ishlamagan kun uchun. */
  @Roles('superadmin')
  @Post('employees/:id/check-in')
  @HttpCode(HttpStatus.CREATED)
  manualCheckIn(@Param('id', ParseIntPipe) id: number, @CurrentFilial() scope: FilialScope) {
    return this.attendance.checkIn(id, { source: 'manual' }, scope);
  }

  @Roles('superadmin')
  @Post('employees/:id/check-out')
  @HttpCode(HttpStatus.OK)
  manualCheckOut(@Param('id', ParseIntPipe) id: number, @CurrentFilial() scope: FilialScope) {
    return this.attendance.checkOut(id, { source: 'manual' }, scope);
  }
}
