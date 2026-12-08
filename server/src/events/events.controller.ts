import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard, type AuthenticatedRequest } from '../auth/guards/jwt-auth.guard.js';
import { Roles } from '../auth/roles.js';
import { AppealDto, AttendanceDto, CreateEventDto, ResolveAppealDto } from './events.dto.js';
import { EventsService } from './events.service.js';

const ID = new ParseIntPipe();

@ApiTags('Events')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('events')
export class EventsController {
  constructor(private readonly events: EventsService) {}

  @Get()
  @Roles('superadmin', 'manager', 'teacher')
  list(@Req() request: AuthenticatedRequest) {
    return this.events.list(request.user!);
  }

  @Post()
  @Roles('superadmin', 'manager')
  create(@Body() dto: CreateEventDto, @Req() request: AuthenticatedRequest) {
    return this.events.create(dto, request.user!.sub);
  }

  @Post(':id/complete')
  @Roles('superadmin', 'manager')
  complete(@Param('id', ID) id: number) {
    return this.events.complete(id);
  }

  @Post(':id/cancel')
  @Roles('superadmin', 'manager')
  cancel(@Param('id', ID) id: number) {
    return this.events.cancel(id);
  }

  @Patch(':id/attendance')
  @Roles('superadmin', 'manager')
  attendance(@Param('id', ID) id: number, @Body() dto: AttendanceDto) {
    return this.events.setAttendance(id, dto);
  }

  @Post('appeals/:appealId/resolve')
  @Roles('superadmin', 'manager')
  resolveAppeal(@Param('appealId', ID) appealId: number, @Body() dto: ResolveAppealDto, @Req() request: AuthenticatedRequest) {
    return this.events.resolveAppeal(appealId, dto, request.user!.sub);
  }

  @Post(':id/roles/:roleId/take')
  @Roles('teacher')
  take(@Param('id', ID) id: number, @Param('roleId', ID) roleId: number, @Req() request: AuthenticatedRequest) {
    return this.events.takeRole(id, roleId, request.user!);
  }

  @Post(':id/release')
  @Roles('teacher')
  release(@Param('id', ID) id: number, @Req() request: AuthenticatedRequest) {
    return this.events.releaseRole(id, request.user!);
  }

  @Post(':id/appeals')
  @Roles('teacher')
  appeal(@Param('id', ID) id: number, @Body() dto: AppealDto, @Req() request: AuthenticatedRequest) {
    return this.events.fileAppeal(id, dto, request.user!);
  }
}
