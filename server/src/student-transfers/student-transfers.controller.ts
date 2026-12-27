import { Body, Controller, Get, Param, ParseIntPipe, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard, type AuthenticatedRequest } from '../auth/guards/jwt-auth.guard.js';
import { Roles } from '../auth/roles.js';
import { CurrentFilial } from '../filials/current-filial.js';
import type { FilialScope } from '../filials/filial-scope.js';
import { CreateTransferDto, DecideTransferDto, StudentTransfersService } from './student-transfers.service.js';

@ApiTags('Student transfers')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
// Ko'chirishni servis menejer yuboradi va qabul qiluvchi filial menejeri tasdiqlaydi; bosh menejer qatnashmaydi.
@Roles('superadmin', 'manager')
@Controller('student-transfers')
export class StudentTransfersController {
  constructor(private readonly transfers: StudentTransfersService) {}

  @Get()
  list(@CurrentFilial() scope: FilialScope, @Query('direction') direction?: string, @Query('status') status?: string) {
    return this.transfers.list(scope, direction === 'outgoing' ? 'outgoing' : 'incoming', status);
  }

  @Get('targets')
  targets() {
    return this.transfers.targets();
  }

  @Post()
  create(@Body() dto: CreateTransferDto, @CurrentFilial() scope: FilialScope, @Req() req: AuthenticatedRequest) {
    return this.transfers.create(dto, scope, req.user!.sub);
  }

  @Post(':id/approve')
  approve(@Param('id', ParseIntPipe) id: number, @Body() dto: DecideTransferDto, @CurrentFilial() scope: FilialScope, @Req() req: AuthenticatedRequest) {
    return this.transfers.approve(id, dto, scope, req.user!.sub);
  }

  @Post(':id/reject')
  reject(@Param('id', ParseIntPipe) id: number, @Body() dto: DecideTransferDto, @CurrentFilial() scope: FilialScope, @Req() req: AuthenticatedRequest) {
    return this.transfers.reject(id, dto, scope, req.user!.sub);
  }

  @Post(':id/cancel')
  cancel(@Param('id', ParseIntPipe) id: number, @CurrentFilial() scope: FilialScope) {
    return this.transfers.cancel(id, scope);
  }
}
