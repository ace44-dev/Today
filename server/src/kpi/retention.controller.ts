import { Body, Controller, Get, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard, type AuthenticatedRequest } from '../auth/guards/jwt-auth.guard.js';
import { Roles } from '../auth/roles.js';
import { CurrentFilial } from '../filials/current-filial.js';
import type { FilialScope } from '../filials/filial-scope.js';
import { AwardRetentionDto, RetentionConfigDto } from './kpi.dto.js';
import { RetentionService } from './retention.service.js';

@ApiTags('Saqlab qolish')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Roles('superadmin')
@Controller('retention')
export class RetentionController {
  constructor(private readonly retention: RetentionService) {}

  /** Menejer o'z natijasini, boshliq va superadmin hamma menejerlarni ko'radi. */
  @Get()
  @Roles('superadmin', 'manager', 'head_manager')
  view(@Req() request: AuthenticatedRequest, @CurrentFilial() scope: FilialScope, @Query('period') period?: string, @Query('managerId') managerId?: string) {
    const id = Number(managerId);
    return this.retention.view(request.user!, scope, period, Number.isInteger(id) && id > 0 ? id : undefined);
  }

  /** Faqat superadmin: chegara, bonus foizi va yopish sanasi. */
  @Get('config')
  config() {
    return this.retention.config();
  }

  @Put('config')
  saveConfig(@Body() dto: RetentionConfigDto) {
    return this.retention.saveConfig(dto);
  }

  /** Faqat superadmin: shart bajarilgan oy uchun KPI belgilaydi. */
  @Post('award')
  award(@Body() dto: AwardRetentionDto, @CurrentFilial() scope: FilialScope) {
    return this.retention.award(dto.userId, dto.period, dto.amount, scope);
  }
}
