import { BadRequestException, Body, Controller, Get, HttpCode, HttpStatus, ParseIntPipe, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard, type AuthenticatedRequest } from '../auth/guards/jwt-auth.guard.js';
import { Roles } from '../auth/roles.js';
import { RateLimit, RateLimitGuard } from '../common/rate-limit.guard.js';
import { parsePage } from '../common/pagination.js';
import { AbsenceNoticesDto, AttendanceService, DEFAULT_ABSENCE_STREAK } from './attendance.service.js';
import { AttendanceDeskService } from './attendance-desk.service.js';
import { SaveSheetDto, UpdateAttendanceSettingsDto } from './attendance-desk.dto.js';

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const today = () => new Date().toISOString().slice(0, 10);

@ApiTags('Attendance')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Roles('superadmin', 'manager')
@Controller('attendance')
export class AttendanceController {
  constructor(
    private readonly attendanceService: AttendanceService,
    private readonly desk: AttendanceDeskService,
  ) {}

  /** Davomat stoli: bugungi jadvaldagi darslar va davomat holati. */
  @Get('desk')
  deskList(@Query('date') date?: string) {
    if (date !== undefined && !DATE.test(date)) throw new BadRequestException('Sana YYYY-MM-DD ko‘rinishida bo‘lsin.');
    return this.desk.pending(date);
  }

  @Get('desk/sheet')
  deskSheet(@Query('groupId', ParseIntPipe) groupId: number, @Query('date') date: string) {
    if (!DATE.test(date ?? '')) throw new BadRequestException('Sana YYYY-MM-DD ko‘rinishida bo‘lsin.');
    return this.desk.sheet(groupId, date);
  }

  @Put('desk/sheet')
  deskSave(@Body() dto: SaveSheetDto, @Req() request: AuthenticatedRequest) {
    return this.desk.save(dto, request.user!);
  }

  @Get('desk/settings')
  deskSettings() {
    return this.desk.getSettings();
  }

  @Put('desk/settings')
  @Roles('superadmin')
  deskUpdateSettings(@Body() dto: UpdateAttendanceSettingsDto) {
    return this.desk.updateSettings(dto);
  }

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

  @Get('streaks')
  streaks(@Query('min') min?: string, @Query('groupId') groupId?: string) {
    const value = Math.floor(Number(min));
    const minStreak = Number.isFinite(value) ? Math.min(Math.max(value, 2), 10) : DEFAULT_ABSENCE_STREAK;
    return this.attendanceService.absenceStreaks(minStreak, Number(groupId) || undefined);
  }

  @Post('absence-notices')
  @UseGuards(RateLimitGuard)
  @RateLimit(10, 60)
  @HttpCode(HttpStatus.OK)
  sendNotices(@Body() dto: AbsenceNoticesDto, @Req() request: AuthenticatedRequest) {
    return this.attendanceService.sendAbsenceNotices(dto, request.user!.sub);
  }
}
