import { Body, Controller, Delete, Get, Param, ParseIntPipe, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard, type AuthenticatedRequest } from '../auth/guards/jwt-auth.guard.js';
import { Roles } from '../auth/roles.js';
import { KPI_ROLES, PenalizeKpiDto, UpdateKpiRuleDto } from './kpi.dto.js';
import { KpiService } from './kpi.service.js';

@ApiTags('KPI')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Roles('superadmin')
@Controller('kpi')
export class KpiController {
  constructor(private readonly kpi: KpiService) {}

  @Get('me')
  @Roles(...KPI_ROLES)
  mine(@Req() request: AuthenticatedRequest) {
    return this.kpi.mine(request.user!.sub, request.user!.role);
  }

  @Get('me/history')
  @Roles(...KPI_ROLES)
  myHistory(@Req() request: AuthenticatedRequest, @Query('period') period?: string) {
    return this.kpi.history(period, request.user!.sub);
  }

  @Get('rules/mine')
  @Roles(...KPI_ROLES)
  myRules(@Req() request: AuthenticatedRequest) {
    return this.kpi.rulesForRole(request.user!.role);
  }

  @Get('rules')
  rules() {
    return this.kpi.rules();
  }

  @Put('rules/:key')
  updateRule(@Param('key') key: string, @Body() dto: UpdateKpiRuleDto) {
    return this.kpi.updateRule(key, dto);
  }

  @Post('penalties')
  penalize(@Body() dto: PenalizeKpiDto) {
    return this.kpi.penalize(dto);
  }

  @Delete('penalties/:id')
  removePenalty(@Param('id', ParseIntPipe) id: number) {
    return this.kpi.removePenalty(id);
  }

  @Get('history')
  history(@Query('period') period?: string, @Query('userId') userId?: string) {
    const id = Number(userId);
    return this.kpi.history(period, Number.isInteger(id) && id > 0 ? id : undefined);
  }

  @Get()
  overview(@Query('period') period?: string) {
    return this.kpi.overview(period);
  }
}
