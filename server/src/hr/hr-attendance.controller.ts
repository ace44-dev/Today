import {
  Body, Controller, Get, HttpCode, HttpStatus, NotFoundException, Param, ParseIntPipe, Patch, Post, Query, Req, Res, StreamableFile, UploadedFiles, UseGuards, UseInterceptors,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { FilesInterceptor } from '@nestjs/platform-express';
import { JwtAuthGuard, type AuthenticatedRequest } from '../auth/guards/jwt-auth.guard.js';
import { Roles } from '../auth/roles.js';
import { CurrentFilial } from '../filials/current-filial.js';
import type { FilialScope } from '../filials/filial-scope.js';
import type { Response } from 'express';
import { AssignShiftDto, FilialGeoDto, UpsertShiftDto } from './dto/attendance.dto.js';
import { HrFaceService } from './hr-face.service.js';
import { HrAttendanceService } from './hr-attendance.service.js';
import { readSelfie, SELFIE_MAX_BYTES } from './hr-selfie.storage.js';

/** HR davomat: superadmin va HR hamma filialni, menejer faqat o'z filialini ko'radi. Sozlamalar faqat superadmin va HR uchun. */
@ApiTags('HR davomat')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('hr/attendance')
export class HrAttendanceController {
  constructor(private readonly attendance: HrAttendanceService, private readonly face: HrFaceService) {}

  /** Menejer markaziy (filialsiz) xodimlarni ko'rmaydi: faqat o'z filiali. */
  private ownFilialOnly(scope: FilialScope, request: AuthenticatedRequest): FilialScope {
    return request.user?.role === 'manager' ? { ...scope, all: false } : scope;
  }

  @Roles('superadmin', 'manager', 'head_manager', 'hr', 'head_teacher')
  @Get('day')
  day(@CurrentFilial() scope: FilialScope, @Req() request: AuthenticatedRequest, @Query('date') date?: string, @Query('filialId') filialId?: string) {
    return this.attendance.day(date, this.ownFilialOnly(scope, request), filialId ? Number(filialId) || undefined : undefined);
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
    return this.attendance.assignShift(id, dto.shiftId, scope, { startTime: dto.startTime, endTime: dto.endTime });
  }

  /** HR xodim kartasiga yuz namunasini yuklaydi (1–3 ta JPEG, har birida bitta yuz). Namunasiz xodim davomat qila olmaydi. */
  @Roles('superadmin', 'hr')
  @Post('employees/:id/face')
  @UseInterceptors(FilesInterceptor('photos', 3, { limits: { fileSize: SELFIE_MAX_BYTES } }))
  uploadFace(@Param('id', ParseIntPipe) id: number, @UploadedFiles() files: Array<{ buffer: Buffer }> | undefined, @CurrentFilial() scope: FilialScope) {
    return this.face.uploadReferences(id, (files ?? []).map((f) => f.buffer), scope);
  }

  @Roles('superadmin', 'hr')
  @Get('employees/:id/face-photo')
  async facePhoto(@Param('id', ParseIntPipe) id: number, @CurrentFilial() scope: FilialScope, @Res({ passthrough: true }) res: Response) {
    const data = await readSelfie(await this.attendance.faceRefName(id, scope));
    if (!data) throw new NotFoundException('Namuna rasm yöq');
    res.set({ 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, no-cache' });
    return new StreamableFile(data);
  }

  @Roles('superadmin', 'hr')
  @Post('employees/:id/reset-face')
  resetFace(@Param('id', ParseIntPipe) id: number, @CurrentFilial() scope: FilialScope) {
    return this.attendance.resetFace(id, scope);
  }

  @Roles('superadmin', 'hr')
  @Patch('positions/:id/shift')
  assignPositionShift(@Param('id', ParseIntPipe) id: number, @Body() dto: AssignShiftDto, @CurrentFilial() scope: FilialScope) {
    return this.attendance.assignPositionShift(id, dto.shiftId, scope);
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
}
