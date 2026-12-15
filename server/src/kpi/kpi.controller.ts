import { Body, Controller, Delete, Get, Param, ParseIntPipe, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard, type AuthenticatedRequest } from '../auth/guards/jwt-auth.guard.js';
import { Roles } from '../auth/roles.js';
import { AwardKpiDto, CreateKpiRuleDto, KPI_ROLES, SetKpiRatingDto, SetSalaryDto, UpdateKpiRuleDto, UpdateKpiSettingsDto } from './kpi.dto.js';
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

  @Get('rules/mine')
  @Roles(...KPI_ROLES)
  myRules(@Req() request: AuthenticatedRequest) {
    return this.kpi.rulesForRole(request.user!.role);
  }

  @Get('rules')
  rules() {
    return this.kpi.rules();
  }

  @Post('rules')
  createRule(@Body() dto: CreateKpiRuleDto) {
    return this.kpi.createRule(dto);
  }

  @Post('awards')
  award(@Body() dto: AwardKpiDto) {
    return this.kpi.award(dto);
  }

  @Delete('awards/:id')
  removeAward(@Param('id', ParseIntPipe) id: number) {
    return this.kpi.removeAward(id);
  }

  @Put('rules/:key')
  updateRule(@Param('key') key: string, @Body() dto: UpdateKpiRuleDto) {
    return this.kpi.updateRule(key, dto);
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

  @Put('settings/:role')
  updateSettings(@Param('role') role: string, @Body() dto: UpdateKpiSettingsDto) {
    return this.kpi.updateSettings(role, dto);
  }

  @Put('salary')
  setSalary(@Body() dto: SetSalaryDto) {
    return this.kpi.setSalary(dto);
  }

  @Put('ratings')
  setRating(@Body() dto: SetKpiRatingDto, @Req() request: AuthenticatedRequest) {
    return this.kpi.setRating(dto, request.user!.sub);
  }

  @Delete('ratings/:userId')
  clearRating(@Param('userId', ParseIntPipe) userId: number, @Query('period') period: string) {
    return this.kpi.clearRating(userId, period);
  }
}
