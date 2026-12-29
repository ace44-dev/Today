import { CurrentFilial } from '../filials/current-filial.js';
import type { FilialScope } from '../filials/filial-scope.js';
import { Body, Controller, Delete, Get, Param, ParseIntPipe, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard, type AuthenticatedRequest } from '../auth/guards/jwt-auth.guard.js';
import { Roles } from '../auth/roles.js';
import { KPI_ROLES, PenalizeKpiDto, UpdateKpiRuleDto } from './kpi.dto.js';
import { KpiService } from './kpi.service.js';

@ApiTags('KPI')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Roles('superadmin', 'chief_accountant')
@Controller('kpi')
export class KpiController {
  constructor(private readonly kpi: KpiService) {}

  /** Bosh moliyachi faqat moliyachilar KPI'sini boshqaradi; Yoshulli hammasini. */
  private only(request: AuthenticatedRequest) {
    return request.user!.role === 'chief_accountant' ? 'accountant' : undefined;
  }

  @Get('me')
  @Roles(...KPI_ROLES)
  mine(@Req() request: AuthenticatedRequest) {
    return this.kpi.mine(request.user!.sub, request.user!.role);
  }

  @Get('me/history')
  @Roles(...KPI_ROLES)
  myHistory(@Req() request: AuthenticatedRequest, @CurrentFilial() scope: FilialScope, @Query('period') period?: string) {
    return this.kpi.history(period, request.user!.sub, scope);
  }

  @Get('rules/mine')
  @Roles(...KPI_ROLES)
  myRules(@Req() request: AuthenticatedRequest) {
    return this.kpi.rulesForRole(request.user!.role);
  }

  @Get('rules')
  rules(@Req() request: AuthenticatedRequest) {
    return this.kpi.rules(this.only(request));
  }

  @Put('rules/:key')
  updateRule(@Param('key') key: string, @Body() dto: UpdateKpiRuleDto, @Req() request: AuthenticatedRequest) {
    return this.kpi.updateRule(key, dto, this.only(request));
  }

  @Post('penalties')
  penalize(@Body() dto: PenalizeKpiDto, @CurrentFilial() scope: FilialScope, @Req() request: AuthenticatedRequest) {
    return this.kpi.penalize(dto, scope, this.only(request));
  }

  @Delete('penalties/:id')
  removePenalty(@Param('id', ParseIntPipe) id: number, @CurrentFilial() scope: FilialScope, @Req() request: AuthenticatedRequest) {
    return this.kpi.removePenalty(id, scope, this.only(request));
  }

  @Get('history')
  history(@CurrentFilial() scope: FilialScope, @Req() request: AuthenticatedRequest, @Query('period') period?: string, @Query('userId') userId?: string) {
    const id = Number(userId);
    return this.kpi.history(period, Number.isInteger(id) && id > 0 ? id : undefined, scope, this.only(request));
  }

  @Get()
  overview(@CurrentFilial() scope: FilialScope, @Req() request: AuthenticatedRequest, @Query('period') period?: string) {
    return this.kpi.overview(period, scope, this.only(request));
  }
}
