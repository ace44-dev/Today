import {
  Body, Controller, Get, HttpCode, HttpStatus, NotFoundException, Param, ParseIntPipe, Patch, Post, Query, Req, Res, StreamableFile, UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard, type AuthenticatedRequest } from '../auth/guards/jwt-auth.guard.js';
import { Roles } from '../auth/roles.js';
import { CurrentFilial } from '../filials/current-filial.js';
import type { FilialScope } from '../filials/filial-scope.js';
import type { Response } from 'express';
import { AssignShiftDto, FilialGeoDto, ReviewAttendanceDto, UpsertShiftDto } from './dto/attendance.dto.js';
import { HrAttendanceService } from './hr-attendance.service.js';
import { readSelfie } from './hr-selfie.storage.js';

/** HR davomat: superadmin va HR hamma filialni, menejer faqat o'z filialini ko'radi. Sozlamalar faqat superadmin va HR uchun. */
@ApiTags('HR davomat')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('hr/attendance')
export class HrAttendanceController {
  constructor(private readonly attendance: HrAttendanceService) {}

  @Roles('superadmin', 'manager', 'head_manager', 'hr', 'head_teacher')
  @Get('day')
  day(@CurrentFilial() scope: FilialScope, @Query('date') date?: string, @Query('filialId') filialId?: string) {
    return this.attendance.day(date, scope, filialId ? Number(filialId) || undefined : undefined);
  }

  @Roles('superadmin', 'manager', 'head_manager', 'hr', 'head_teacher')
  @Patch(':id/review')
  review(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ReviewAttendanceDto,
    @Req() request: AuthenticatedRequest,
    @CurrentFilial() scope: FilialScope,
  ) {
    return this.attendance.review(id, dto, request.user!.sub, scope);
  }

  @Roles('superadmin', 'manager', 'head_manager', 'hr', 'head_teacher')
  @Get(':id/photo/:kind')
  async photo(
    @Param('id', ParseIntPipe) id: number,
    @Param('kind') kind: string,
    @CurrentFilial() scope: FilialScope,
    @Res({ passthrough: true }) res: Response,
  ) {
    if (kind !== 'in' && kind !== 'out') throw new NotFoundException('Selfi topilmadi');
    const name = await this.attendance.selfieName(id, kind, scope);
    const data = await readSelfie(name);
    if (!data) throw new NotFoundException('Selfi topilmadi');
    res.set({ 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=3600' });
    return new StreamableFile(data);
  }

  @Roles('superadmin', 'manager', 'head_manager', 'hr', 'head_teacher')
  @Get('shifts')
  shifts() {
    return this.attendance.listShifts();
  }

  @Roles('superadmin', 'hr')
  @Post('shifts')
  createShift(@Body() dto: UpsertShiftDto) {
    return this.attendance.createShift(dto);
  }

  @Roles('superadmin', 'hr')
  @Patch('shifts/:id')
  updateShift(@Param('id', ParseIntPipe) id: number, @Body() dto: UpsertShiftDto) {
    return this.attendance.updateShift(id, dto);
  }

  @Roles('superadmin', 'hr')
  @Patch('employees/:id/shift')
  assignShift(@Param('id', ParseIntPipe) id: number, @Body() dto: AssignShiftDto, @CurrentFilial() scope: FilialScope) {
    return this.attendance.assignShift(id, dto.shiftId, scope);
  }

  @Roles('superadmin', 'hr')
  @Get('employees/:id/month')
  async employeeMonth(@Param('id', ParseIntPipe) id: number, @CurrentFilial() scope: FilialScope, @Query('month') month?: string) {
    await this.attendance.assertVisible(id, scope);
    return this.attendance.month(id, month);
  }

  @Roles('superadmin', 'hr')
  @Get('filial-geo')
  filialGeo() {
    return this.attendance.listFilialGeo();
  }

  @Roles('superadmin', 'hr')
  @Patch('filial-geo/:id')
  setFilialGeo(@Param('id', ParseIntPipe) id: number, @Body() dto: FilialGeoDto) {
    return this.attendance.setFilialGeo(id, dto);
  }

  /** Qo'lda belgilash (HR): xodimning telefoni ishlamagan kun uchun. */
  @Roles('superadmin', 'hr')
  @Post('employees/:id/check-in')
  @HttpCode(HttpStatus.CREATED)
  manualCheckIn(@Param('id', ParseIntPipe) id: number, @CurrentFilial() scope: FilialScope) {
    return this.attendance.checkIn(id, { source: 'manual' }, scope);
  }

  @Roles('superadmin', 'hr')
  @Post('employees/:id/check-out')
  @HttpCode(HttpStatus.OK)
  manualCheckOut(@Param('id', ParseIntPipe) id: number, @CurrentFilial() scope: FilialScope) {
    return this.attendance.checkOut(id, { source: 'manual' }, scope);
  }
}
