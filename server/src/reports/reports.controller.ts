import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentFilial } from '../filials/current-filial.js';
import type { FilialScope } from '../filials/filial-scope.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { Roles } from '../auth/roles.js';
import { BookEconomicsService } from './book-economics.service.js';
import { ReportsService } from './reports.service.js';
import { DailyControlService } from './daily-control.service.js';

@ApiTags('Reports')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Roles('superadmin')
@Controller('reports')
export class ReportsController {
  constructor(
    private readonly reportsService: ReportsService,
    private readonly bookEconomics: BookEconomicsService,
    private readonly dailyControl: DailyControlService,
  ) {}

  @Get('ceo')
  ceo(@CurrentFilial() scope: FilialScope) {
    return this.reportsService.ceo(scope);
  }

  /** Bosh ekran: bugungi va shu oygi sotuv (lid → keldi → to'ladi), saqlab qolish va guruhlar. */
  @Get('daily')
  daily(@CurrentFilial() scope: FilialScope) {
    return this.dailyControl.overview(scope);
  }

  /** "Butun davr" uchun: markazda birinchi ma'lumot (to'lov, qabul, guruh, xarajat, kitob) yozilgan kun. */
  @Get('first-date')
  firstDate() {
    return this.reportsService.firstDate();
  }

  @Get('books')
  books(@CurrentFilial() scope: FilialScope, @Query('from') from?: string, @Query('to') to?: string) {
    return this.bookEconomics.books(scope, from, to);
  }

  @Get('expenses')
  expenses(@CurrentFilial() scope: FilialScope, @Query('from') from?: string, @Query('to') to?: string) {
    return this.bookEconomics.expenses(scope, from, to);
  }

  @Get('analytics')
  analytics(@CurrentFilial() scope: FilialScope, @Query('from') from?: string, @Query('to') to?: string) {
    return this.reportsService.analytics(scope, from, to);
  }

  @Get('overview')
  overview(@CurrentFilial() scope: FilialScope, @Query('from') from?: string, @Query('to') to?: string) {
    return this.reportsService.overview(scope, from, to);
  }
}
