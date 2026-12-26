import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseIntPipe, Patch, Post, Put, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard, type AuthenticatedRequest } from '../auth/guards/jwt-auth.guard.js';
import { Roles } from '../auth/roles.js';
import { CurrentFilial } from '../filials/current-filial.js';
import type { FilialScope } from '../filials/filial-scope.js';
import { ExtendProbationDto, MarkPaidDto, ProbationNoteDto, StartProbationDto, TestPlanDto, UpsertPaySettingsDto } from './dto/probation.dto.js';
import { tashkentClock } from './hr-attendance-logic.js';
import { HrProbationService } from './hr-probation.service.js';

const today = () => tashkentClock(new Date()).date;

/** HR: maosh sozlamalari (umumiy → lavozim → xodim) va sinov muddati. */
@ApiTags('HR')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('hr')
export class HrProbationController {
  constructor(private readonly probation: HrProbationService) {}

  @Roles('superadmin', 'hr', 'accountant', 'chief_accountant')
  @Get('pay-settings')
  settings() {
    return this.probation.listSettings();
  }

  @Roles('superadmin', 'hr')
  @Put('pay-settings')
  upsert(@Body() dto: UpsertPaySettingsDto, @Req() request: AuthenticatedRequest) {
    // Pul maydonlarini (oylik, sinov kunlik puli, kechikish jarimasi) faqat superadmin o'zgartiradi; HR sinov va test qoidalarini sozlaydi.
    return this.probation.upsertSettings(dto, request.user!.sub, request.user!.role === 'superadmin');
  }

  @Roles('superadmin', 'hr', 'accountant', 'chief_accountant')
  @Get('employees/:id/probation')
  overview(@Param('id', ParseIntPipe) id: number, @CurrentFilial() scope: FilialScope) {
    return this.probation.overview(id, scope);
  }

  @Roles('superadmin', 'hr')
  @Put('employees/:id/probation/test-plan')
  testPlan(@Param('id', ParseIntPipe) id: number, @Body() dto: TestPlanDto, @CurrentFilial() scope: FilialScope) {
    return this.probation.setTestPlan(id, dto.items, scope);
  }

  @Roles('superadmin', 'hr')
  @Post('employees/:id/probation/extend')
  extend(@Param('id', ParseIntPipe) id: number, @Body() dto: ExtendProbationDto, @Req() request: AuthenticatedRequest, @CurrentFilial() scope: FilialScope) {
    return this.probation.extend(id, dto.days, request.user!.sub, scope);
  }

  @Roles('superadmin', 'hr')
  @Post('employees/:id/probation/start')
  @HttpCode(HttpStatus.CREATED)
  start(
    @Param('id', ParseIntPipe) id: number, @Body() dto: StartProbationDto,
    @Req() request: AuthenticatedRequest, @CurrentFilial() scope: FilialScope,
  ) {
    return this.probation.start(id, dto, request.user!.sub, scope, today());
  }

  @Roles('superadmin', 'hr')
  @Post('employees/:id/probation/fail')
  @HttpCode(HttpStatus.OK)
  fail(@Param('id', ParseIntPipe) id: number, @Body() dto: ProbationNoteDto, @CurrentFilial() scope: FilialScope) {
    return this.probation.fail(id, dto.reason, scope);
  }

  @Roles('superadmin', 'hr')
  @Post('employees/:id/probation/hire')
  @HttpCode(HttpStatus.OK)
  hire(@Param('id', ParseIntPipe) id: number, @Req() request: AuthenticatedRequest, @CurrentFilial() scope: FilialScope) {
    return this.probation.hire(id, scope, today(), request.user!.sub);
  }

  @Roles('superadmin', 'hr')
  @Post('employees/:id/probation/leave')
  @HttpCode(HttpStatus.OK)
  leave(@Param('id', ParseIntPipe) id: number, @Body() dto: ProbationNoteDto, @CurrentFilial() scope: FilialScope) {
    return this.probation.leave(id, dto.reason, scope, today());
  }

  @Roles('superadmin', 'accountant')
  @Patch('probation-payments/:id')
  markPaid(
    @Param('id', ParseIntPipe) id: number, @Body() dto: MarkPaidDto,
    @Req() request: AuthenticatedRequest, @CurrentFilial() scope: FilialScope,
  ) {
    return this.probation.markPaid(id, dto.paid, request.user!.sub, scope);
  }
}
