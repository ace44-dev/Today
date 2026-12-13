import { Body, Controller, Get, Param, ParseIntPipe, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard, type AuthenticatedRequest } from '../auth/guards/jwt-auth.guard.js';
import { Roles } from '../auth/roles.js';
import { AssignMakeupDto, CompleteMakeupDto, TakeMakeupDto, UpdateMakeupSettingsDto } from './makeups.dto.js';
import { MakeupsService } from './makeups.service.js';

const ID = new ParseIntPipe();

@ApiTags('Makeups')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('makeups')
export class MakeupsController {
  constructor(private readonly makeups: MakeupsService) {}

  @Get()
  @Roles('superadmin', 'manager', 'support_teacher')
  list(@Req() request: AuthenticatedRequest, @Query('status') status?: string) {
    return this.makeups.list(request.user!, status);
  }

  @Get('support-teachers')
  @Roles('superadmin', 'manager')
  supportTeachers() {
    return this.makeups.supportTeachers();
  }

  @Get('pay')
  @Roles('superadmin', 'manager', 'teacher', 'support_teacher')
  pay(@Req() request: AuthenticatedRequest, @Query('period') period?: string) {
    return this.makeups.pay(request.user!, period);
  }

  @Get('settings')
  @Roles('superadmin', 'manager', 'teacher', 'support_teacher')
  settings() {
    return this.makeups.getSettings();
  }

  @Put('settings')
  @Roles('superadmin')
  updateSettings(@Body() dto: UpdateMakeupSettingsDto) {
    return this.makeups.updateSettings(dto);
  }

  @Post(':id/take')
  @Roles('support_teacher')
  take(@Param('id', ID) id: number, @Body() dto: TakeMakeupDto, @Req() request: AuthenticatedRequest) {
    return this.makeups.take(id, request.user!, dto.scheduledDate);
  }

  @Post(':id/assign')
  @Roles('superadmin', 'manager')
  assign(@Param('id', ID) id: number, @Body() dto: AssignMakeupDto) {
    return this.makeups.assign(id, dto);
  }

  @Post(':id/release')
  @Roles('superadmin', 'manager', 'support_teacher')
  release(@Param('id', ID) id: number, @Req() request: AuthenticatedRequest) {
    return this.makeups.release(id, request.user!);
  }

  @Post(':id/complete')
  @Roles('superadmin', 'support_teacher')
  complete(@Param('id', ID) id: number, @Body() dto: CompleteMakeupDto, @Req() request: AuthenticatedRequest) {
    return this.makeups.complete(id, dto, request.user!);
  }

  @Post(':id/cancel')
  @Roles('superadmin', 'manager')
  cancel(@Param('id', ID) id: number) {
    return this.makeups.cancel(id);
  }
}
