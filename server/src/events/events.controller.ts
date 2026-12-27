import { CurrentFilial } from '../filials/current-filial.js';
import { FilialOwned, FilialOwnedGuard } from '../filials/filial-owned.guard.js';
import type { FilialScope } from '../filials/filial-scope.js';
import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard, type AuthenticatedRequest } from '../auth/guards/jwt-auth.guard.js';
import { Roles } from '../auth/roles.js';
import { AppealDto, AttendanceDto, CreateEventDto, ResolveAppealDto } from './events.dto.js';
import { EventsService } from './events.service.js';

const ID = new ParseIntPipe();

@ApiTags('Events')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, FilialOwnedGuard)
@Controller('events')
export class EventsController {
  constructor(private readonly events: EventsService) {}

  @Get()
  @Roles('superadmin', 'manager', 'head_manager', 'teacher', 'head_teacher')
  list(@Req() request: AuthenticatedRequest, @CurrentFilial() scope: FilialScope) {
    return this.events.list(request.user!, scope);
  }

  // Tadbirni bosh menejer rejalashtiradi va yakunlaydi; davomatni menejer ham belgilaydi.
  @Post()
  @Roles('superadmin', 'head_manager')
  create(@Body() dto: CreateEventDto, @Req() request: AuthenticatedRequest, @CurrentFilial() scope: FilialScope) {
    return this.events.create(dto, request.user!.sub, scope);
  }

  @Post(':id/complete')
  @FilialOwned('events')
  @Roles('superadmin', 'head_manager')
  complete(@Param('id', ID) id: number) {
    return this.events.complete(id);
  }

  @Post(':id/cancel')
  @FilialOwned('events')
  @Roles('superadmin', 'head_manager')
  cancel(@Param('id', ID) id: number) {
    return this.events.cancel(id);
  }

  @Patch(':id/attendance')
  @FilialOwned('events')
  @Roles('superadmin', 'manager', 'head_manager')
  attendance(@Param('id', ID) id: number, @Body() dto: AttendanceDto) {
    return this.events.setAttendance(id, dto);
  }

  @Post('appeals/:appealId/resolve')
  @FilialOwned('event_appeals', { param: 'appealId' })
  @Roles('superadmin', 'manager', 'head_manager')
  resolveAppeal(@Param('appealId', ID) appealId: number, @Body() dto: ResolveAppealDto, @Req() request: AuthenticatedRequest) {
    return this.events.resolveAppeal(appealId, dto, request.user!.sub);
  }

  @Post(':id/roles/:roleId/take')
  @FilialOwned('events')
  @Roles('teacher')
  take(@Param('id', ID) id: number, @Param('roleId', ID) roleId: number, @Req() request: AuthenticatedRequest) {
    return this.events.takeRole(id, roleId, request.user!);
  }

  @Post(':id/release')
  @FilialOwned('events')
  @Roles('teacher')
  release(@Param('id', ID) id: number, @Req() request: AuthenticatedRequest) {
    return this.events.releaseRole(id, request.user!);
  }

  @Post(':id/appeals')
  @FilialOwned('events')
  @Roles('teacher')
  appeal(@Param('id', ID) id: number, @Body() dto: AppealDto, @Req() request: AuthenticatedRequest) {
    return this.events.fileAppeal(id, dto, request.user!);
  }
}
