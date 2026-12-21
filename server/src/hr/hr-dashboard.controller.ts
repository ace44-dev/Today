import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { Roles } from '../auth/roles.js';
import { CurrentFilial } from '../filials/current-filial.js';
import type { FilialScope } from '../filials/filial-scope.js';
import { HrDashboardService } from './hr-dashboard.service.js';

/** HR bosh sahifasi ma'lumotlari. */
@ApiTags('HR')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Roles('superadmin', 'hr')
@Controller('hr/dashboard')
export class HrDashboardController {
  constructor(private readonly dashboard: HrDashboardService) {}

  @Get()
  overview(@CurrentFilial() scope: FilialScope, @Query('filialId') filialId?: string) {
    return this.dashboard.overview(scope, filialId ? Number(filialId) || undefined : undefined);
  }
}
