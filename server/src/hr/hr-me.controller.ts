import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseIntPipe, Post, Query, Req, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiTags } from '@nestjs/swagger';
import { RateLimit, RateLimitGuard } from '../common/rate-limit.guard.js';
import { MarkBodyDto } from './dto/me.dto.js';
import { FinishTestDto, StartTestDto } from './dto/test.dto.js';
import { LeaveRequestDto } from './dto/payroll.dto.js';
import { tashkentClock } from './hr-attendance-logic.js';
import { HrPayrollService } from './hr-payroll.service.js';
import { HrTestsService } from './hr-tests.service.js';
import { HrAttendanceService } from './hr-attendance.service.js';
import { HrMeGuard, type HrSessionRequest } from './hr-session.js';
import { removeSelfie, saveSelfie, SELFIE_MAX_BYTES } from './hr-selfie.storage.js';

/** Xodimning o'z davomati: faqat Telegram Mini App sessiyasi bilan (`HrMeGuard`). */
@ApiTags('HR xodim')
@UseGuards(HrMeGuard)
@Controller('hr/me')
export class HrMeController {
  constructor(
    private readonly attendance: HrAttendanceService,
    private readonly tests: HrTestsService,
    private readonly payroll: HrPayrollService,
  ) {}

  @Get('leaves')
  leaves(@Req() request: HrSessionRequest) {
    return this.payroll.listOwn(request.hrEmployeeId!);
  }

  @Post('leaves')
  @UseGuards(RateLimitGuard)
  @RateLimit(10, 60)
  createLeave(@Req() request: HrSessionRequest, @Body() dto: LeaveRequestDto) {
    return this.payroll.createOwn(request.hrEmployeeId!, dto, tashkentClock(new Date()).date);
  }

  @Post('leaves/:id/cancel')
  @HttpCode(HttpStatus.OK)
  cancelLeave(@Req() request: HrSessionRequest, @Param('id', ParseIntPipe) id: number) {
    return this.payroll.cancelOwn(request.hrEmployeeId!, id);
  }

  @Get('payslip')
  payslip(@Req() request: HrSessionRequest) {
    return this.payroll.myLatest(request.hrEmployeeId!);
  }

  @Get()
  me(@Req() request: HrSessionRequest) {
    return this.attendance.me(request.hrEmployeeId!);
  }

  @Get('tests/due')
  testsDue(@Req() request: HrSessionRequest) {
    return this.tests.due(request.hrEmployeeId!);
  }

  @Post('tests/start')
  @HttpCode(HttpStatus.OK)
  @UseGuards(RateLimitGuard)
  @RateLimit(10, 60)
  testsStart(@Req() request: HrSessionRequest, @Body() dto: StartTestDto) {
    return this.tests.start(request.hrEmployeeId!, dto.kind);
  }

  @Post('tests/:id/finish')
  @HttpCode(HttpStatus.OK)
  testsFinish(@Req() request: HrSessionRequest, @Param('id', ParseIntPipe) id: number, @Body() dto: FinishTestDto) {
    return this.tests.finish(request.hrEmployeeId!, id, dto.answers);
  }

  @Get('month')
  month(@Req() request: HrSessionRequest, @Query('month') month?: string) {
    return this.attendance.month(request.hrEmployeeId!, month);
  }

  @Post('check-in')
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(RateLimitGuard)
  @RateLimit(10, 60)
  @UseInterceptors(FileInterceptor('photo', { limits: { fileSize: SELFIE_MAX_BYTES } }))
  async checkIn(@Req() request: HrSessionRequest, @UploadedFile() file: { buffer: Buffer } | undefined, @Body() body: MarkBodyDto) {
    const photo = await saveSelfie(file?.buffer);
    try {
      return await this.attendance.checkIn(request.hrEmployeeId!, { lat: body.lat, lng: body.lng, photo, source: 'app' });
    } catch (error) {
      await removeSelfie(photo);
      throw error;
    }
  }

  @Post('check-out')
  @HttpCode(HttpStatus.OK)
  @UseGuards(RateLimitGuard)
  @RateLimit(10, 60)
  @UseInterceptors(FileInterceptor('photo', { limits: { fileSize: SELFIE_MAX_BYTES } }))
  async checkOut(@Req() request: HrSessionRequest, @UploadedFile() file: { buffer: Buffer } | undefined, @Body() body: MarkBodyDto) {
    const photo = await saveSelfie(file?.buffer);
    try {
      return await this.attendance.checkOut(request.hrEmployeeId!, { lat: body.lat, lng: body.lng, photo, source: 'app' });
    } catch (error) {
      await removeSelfie(photo);
      throw error;
    }
  }
}
