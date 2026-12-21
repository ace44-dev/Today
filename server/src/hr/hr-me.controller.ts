import { Body, Controller, Get, HttpCode, HttpStatus, Post, Query, Req, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiTags } from '@nestjs/swagger';
import { RateLimit, RateLimitGuard } from '../common/rate-limit.guard.js';
import { MarkBodyDto } from './dto/me.dto.js';
import { HrAttendanceService } from './hr-attendance.service.js';
import { HrMeGuard, type HrSessionRequest } from './hr-session.js';
import { removeSelfie, saveSelfie, SELFIE_MAX_BYTES } from './hr-selfie.storage.js';

/** Xodimning o'z davomati: faqat Telegram Mini App sessiyasi bilan (`HrMeGuard`). */
@ApiTags('HR xodim')
@UseGuards(HrMeGuard)
@Controller('hr/me')
export class HrMeController {
  constructor(private readonly attendance: HrAttendanceService) {}

  @Get()
  me(@Req() request: HrSessionRequest) {
    return this.attendance.me(request.hrEmployeeId!);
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
