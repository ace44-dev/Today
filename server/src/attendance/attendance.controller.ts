import { BadRequestException, Body, Controller, Get, HttpCode, HttpStatus, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard, type AuthenticatedRequest } from '../auth/guards/jwt-auth.guard.js';
import { Roles } from '../auth/roles.js';
import { RateLimit, RateLimitGuard } from '../common/rate-limit.guard.js';
import { parsePage } from '../common/pagination.js';
import { AbsenceNoticesDto, AttendanceService } from './attendance.service.js';

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const today = () => new Date().toISOString().slice(0, 10);

@ApiTags('Attendance')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Roles('superadmin', 'manager')
@Controller('attendance')
export class AttendanceController {
  constructor(private readonly attendanceService: AttendanceService) {}

  @Get('groups')
  groups() {
    return this.attendanceService.groups();
  }

  @Get()
  report(
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('groupId') groupId?: string,
    @Query('q') q?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    const end = to ?? today();
    const start = from ?? new Date(Date.now() - 29 * 86_400_000).toISOString().slice(0, 10);
    if (!DATE.test(start) || !DATE.test(end)) throw new BadRequestException('Sana YYYY-MM-DD ko‘rinishida bo‘lsin.');
    return this.attendanceService.report({
      from: start,
      to: end,
      groupId: Number(groupId) || undefined,
      q,
      paging: parsePage(page, pageSize),
    });
  }

  @Get('absent')
  absent(@Query('date') date?: string, @Query('groupId') groupId?: string) {
    const day = date ?? today();
    if (!DATE.test(day)) throw new BadRequestException('Sana YYYY-MM-DD ko‘rinishida bo‘lsin.');
    return this.attendanceService.absentOn(day, Number(groupId) || undefined);
  }

  @Post('absence-notices')
  @UseGuards(RateLimitGuard)
  @RateLimit(10, 60)
  @HttpCode(HttpStatus.OK)
  sendNotices(@Body() dto: AbsenceNoticesDto, @Req() request: AuthenticatedRequest) {
    return this.attendanceService.sendAbsenceNotices(dto, request.user!.sub);
  }
}
