import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseIntPipe, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard, type AuthenticatedRequest } from '../auth/guards/jwt-auth.guard.js';
import { Roles } from '../auth/roles.js';
import { CurrentFilial } from '../filials/current-filial.js';
import type { FilialScope } from '../filials/filial-scope.js';
import { GeneratePayrollDto, HrLeaveCreateDto, LeaveDecisionDto, PayrollAdjustmentDto } from './dto/payroll.dto.js';
import { tashkentClock } from './hr-attendance-logic.js';
import { HrPayrollService } from './hr-payroll.service.js';

const today = () => tashkentClock(new Date()).date;
const currentMonth = () => today().slice(0, 7);

/** HR: ta'til so'rovlari va oylik hisob. */
@ApiTags('HR')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('hr')
export class HrPayrollController {
  constructor(private readonly payroll: HrPayrollService) {}

  @Roles('superadmin', 'hr', 'manager', 'head_manager')
  @Get('leaves')
  leaves(@CurrentFilial() scope: FilialScope, @Query('status') status?: string, @Query('filialId') filialId?: string) {
    return this.payroll.listAll(scope, status, filialId ? Number(filialId) : undefined);
  }

  @Roles('superadmin', 'hr')
  @Post('leaves')
  createLeave(@Body() dto: HrLeaveCreateDto, @Req() request: AuthenticatedRequest, @CurrentFilial() scope: FilialScope) {
    return this.payroll.createByHr(dto, request.user!.sub, scope, today());
  }

  @Roles('superadmin', 'hr', 'manager', 'head_manager')
  @Post('leaves/:id/decide')
  @HttpCode(HttpStatus.OK)
  decide(@Param('id', ParseIntPipe) id: number, @Body() dto: LeaveDecisionDto, @Req() request: AuthenticatedRequest, @CurrentFilial() scope: FilialScope) {
    return this.payroll.decide(id, dto, { userId: request.user!.sub, role: request.user!.role }, scope);
  }

  @Roles('superadmin', 'hr', 'accountant', 'chief_accountant')
  @Get('payroll')
  list(@CurrentFilial() scope: FilialScope, @Query('month') month?: string, @Query('filialId') filialId?: string) {
    return this.payroll.list(/^\d{4}-\d{2}$/.test(month ?? '') ? (month as string) : currentMonth(), scope, filialId ? Number(filialId) : undefined);
  }

  @Roles('superadmin')
  @Post('payroll/generate')
  @HttpCode(HttpStatus.OK)
  generate(@Body() dto: GeneratePayrollDto, @CurrentFilial() scope: FilialScope) {
    return this.payroll.generate(dto, scope, today());
  }

  @Roles('superadmin', 'hr', 'accountant', 'chief_accountant')
  @Get('payroll/:id')
  detail(@Param('id', ParseIntPipe) id: number, @CurrentFilial() scope: FilialScope) {
    return this.payroll.detail(id, scope);
  }

  @Roles('superadmin', 'chief_accountant')
  @Post('payroll/:id/adjustments')
  addAdjustment(@Param('id', ParseIntPipe) id: number, @Body() dto: PayrollAdjustmentDto, @Req() request: AuthenticatedRequest, @CurrentFilial() scope: FilialScope) {
    return this.payroll.addAdjustment(id, dto, request.user!.sub, scope, today());
  }

  @Roles('superadmin', 'chief_accountant')
  @Delete('payroll/:id/adjustments/:adjustmentId')
  removeAdjustment(@Param('id', ParseIntPipe) id: number, @Param('adjustmentId', ParseIntPipe) adjustmentId: number, @CurrentFilial() scope: FilialScope) {
    return this.payroll.removeAdjustment(id, adjustmentId, scope, today());
  }

  /** Jarimalar tarixi: kim, qaysi oy, nima uchun, qancha (faqat superadmin). */
  @Roles('superadmin')
  @Get('fines')
  fines(@CurrentFilial() scope: FilialScope, @Query('month') month?: string) {
    return this.payroll.listFines(scope, month && /^\d{4}-\d{2}$/.test(month) ? month : undefined);
  }

  @Roles('superadmin')
  @Post('fines/:id/cancel')
  cancelFine(@Param('id', ParseIntPipe) id: number, @Body() body: { reason?: string }, @Req() request: AuthenticatedRequest, @CurrentFilial() scope: FilialScope) {
    return this.payroll.setFineCancelled(id, true, typeof body?.reason === 'string' ? body.reason : null, request.user!.sub, scope, today());
  }

  @Roles('superadmin')
  @Post('fines/:id/restore')
  restoreFine(@Param('id', ParseIntPipe) id: number, @Req() request: AuthenticatedRequest, @CurrentFilial() scope: FilialScope) {
    return this.payroll.setFineCancelled(id, false, null, request.user!.sub, scope, today());
  }

  @Roles('superadmin')
  @Post('payroll/:id/approve')
  @HttpCode(HttpStatus.OK)
  approve(@Param('id', ParseIntPipe) id: number, @Req() request: AuthenticatedRequest, @CurrentFilial() scope: FilialScope) {
    return this.payroll.approve(id, request.user!.sub, scope);
  }

  @Roles('superadmin', 'accountant', 'chief_accountant')
  @Post('payroll/:id/pay')
  @HttpCode(HttpStatus.OK)
  pay(@Param('id', ParseIntPipe) id: number, @CurrentFilial() scope: FilialScope) {
    return this.payroll.pay(id, scope);
  }
}
