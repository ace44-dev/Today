import { CurrentFilial } from '../filials/current-filial.js';
import { FilialOwned, FilialOwnedGuard } from '../filials/filial-owned.guard.js';
import type { FilialScope } from '../filials/filial-scope.js';
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
  Res,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  JwtAuthGuard,
  type AuthenticatedRequest,
} from '../auth/guards/jwt-auth.guard.js';
import { Roles } from '../auth/roles.js';
import { parsePage } from '../common/pagination.js';
import { RateLimit, RateLimitGuard } from '../common/rate-limit.guard.js';
import { CreateExpenseDto, CreatePaymentDto, PaymentMethodDto, SaveCoursePricesDto, SetTeacherShareDto, TeacherPayoutDto, UpdateExpenseDto, UpdatePaymentDto, UpdatePaymentMethodDto } from './finance.dto.js';
import { FinanceReportService } from './finance-report.service.js';
import { FinanceService } from './finance.service.js';
import { TeacherPayrollService } from './teacher-payroll.service.js';
import { ownerOfRequest, type GroupOwner } from '../groups/group-owner.js';

/** So'rov egasi: menejer/moliyachi faqat o'z guruhlarini ko'radi. */
const owner = (request?: AuthenticatedRequest): GroupOwner | undefined => ownerOfRequest(request);

@ApiTags('Finance')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, FilialOwnedGuard)
@Controller('finance')
export class FinanceController {
  constructor(
    private readonly financeService: FinanceService,
    private readonly report: FinanceReportService,
    private readonly payroll: TeacherPayrollService,
  ) {}

  @Get('payments')
  @Roles('superadmin', 'manager', 'head_manager', 'accountant', 'chief_accountant')
  listPayments(
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('q') q?: string,
    @Query('method') method?: string,
    @Query('groupId') groupId?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
    @CurrentFilial() scope?: FilialScope,
    @Req() request?: AuthenticatedRequest,
  ) {
    const group = Math.floor(Number(groupId));
    return this.financeService.listPayments(from, to, {
      q,
      method,
      groupId: group >= 1 ? group : undefined,
      paging: parsePage(page, pageSize),
    }, scope!, owner(request));
  }

  @Post('payments')
  @Roles('superadmin', 'manager', 'head_manager', 'accountant', 'chief_accountant')
  createPayment(@Body() dto: CreatePaymentDto, @Req() request: AuthenticatedRequest, @CurrentFilial() scope: FilialScope) {
    return this.financeService.createPayment(dto, request.user!.sub, scope);
  }

  @Get('payment-methods')
  @Roles('superadmin', 'manager', 'head_manager', 'accountant', 'chief_accountant')
  paymentMethods() {
    return this.financeService.listPaymentMethods();
  }

  @Post('payment-methods')
  @Roles('superadmin', 'accountant', 'chief_accountant')
  createPaymentMethod(@Body() dto: PaymentMethodDto) {
    return this.financeService.createPaymentMethod(dto.label);
  }

  @Patch('payment-methods/:key')
  @Roles('superadmin', 'chief_accountant')
  updatePaymentMethod(@Param('key') key: string, @Body() dto: UpdatePaymentMethodDto) {
    return this.financeService.updatePaymentMethod(key, dto);
  }

  @Patch('payments/:id')
  @FilialOwned('payments')
  @Roles('superadmin')
  updatePayment(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdatePaymentDto) {
    return this.financeService.updatePayment(id, dto);
  }

  @Delete('payments/:id')
  @FilialOwned('payments')
  @Roles('superadmin')
  deletePayment(@Param('id', ParseIntPipe) id: number) {
    return this.financeService.deletePayment(id);
  }

  @Get('expenses')
  @Roles('superadmin', 'accountant', 'chief_accountant')
  listExpenses(
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('q') q?: string,
    @Query('category') category?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
    @CurrentFilial() scope?: FilialScope,
  ) {
    return this.financeService.listExpenses(from, to, { q, category, paging: parsePage(page, pageSize) }, scope!);
  }

  /** Xarajatlarni yuklab olish: PDF (chop etish sahifasi) uchun ma'lumot. */
  @Get('expenses/export')
  @Roles('superadmin', 'accountant', 'chief_accountant')
  exportExpensesData(@Query('from') from?: string, @Query('to') to?: string, @Query('category') category?: string, @CurrentFilial() scope?: FilialScope) {
    return this.financeService.expenseExport(from, to, category, scope!);
  }

  /** Xarajatlarni yuklab olish: Excel. */
  @Get('expenses/export.xlsx')
  @Roles('superadmin', 'accountant', 'chief_accountant')
  @UseGuards(RateLimitGuard)
  @RateLimit(20, 60)
  async exportExpensesXlsx(
    @Res({ passthrough: true }) response: Response,
    @Query('from') from?: string, @Query('to') to?: string, @Query('category') category?: string,
    @CurrentFilial() scope?: FilialScope,
  ) {
    const { buffer, filename } = await this.report.buildExpenses(from, to, category, scope!);
    response.set({
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'no-store',
    });
    return new StreamableFile(buffer);
  }

  @Post('expenses')
  @Roles('superadmin', 'accountant', 'chief_accountant')
  createExpense(@Body() dto: CreateExpenseDto, @Req() request: AuthenticatedRequest, @CurrentFilial() scope: FilialScope) {
    return this.financeService.createExpense(dto, request.user!.sub, scope);
  }

  @Patch('expenses/:id')
  @FilialOwned('expenses')
  @Roles('superadmin')
  updateExpense(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateExpenseDto) {
    return this.financeService.updateExpense(id, dto);
  }

  @Delete('expenses/:id')
  @FilialOwned('expenses')
  @Roles('superadmin')
  deleteExpense(@Param('id', ParseIntPipe) id: number) {
    return this.financeService.deleteExpense(id);
  }

  @Get('plan/accountants')
  @Roles('superadmin', 'chief_accountant')
  accountantsPlan(@Query('month') month: string | undefined, @CurrentFilial() scope: FilialScope) {
    return this.financeService.accountantsPlan(month, scope);
  }

  @Get('plan')
  @Roles('superadmin', 'accountant', 'chief_accountant')
  plan(@Query('month') month: string | undefined, @Req() request: AuthenticatedRequest, @CurrentFilial() scope: FilialScope) {
    return this.financeService.monthPlan(month, request.user!.sub, request.user!.role, scope);
  }

  @Get('course-prices')
  @Roles('superadmin', 'manager', 'head_manager', 'accountant', 'chief_accountant')
  coursePrices() {
    return this.financeService.coursePrices();
  }

  @Put('course-prices')
  @Roles('superadmin', 'chief_accountant')
  saveCoursePrices(@Body() dto: SaveCoursePricesDto) {
    return this.financeService.saveCoursePrices(dto.items);
  }

  @Get('debts')
  @Roles('superadmin', 'manager', 'head_manager', 'yurist', 'accountant', 'chief_accountant')
  debts(
    @Query('groupId') groupId?: string,
    @Query('q') q?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
    @CurrentFilial() scope?: FilialScope,
    @Req() request?: AuthenticatedRequest,
  ) {
    const parsed = Math.floor(Number(groupId));
    return this.financeService.debts(parsed >= 1 ? parsed : undefined, {
      q,
      paging: parsePage(page, pageSize),
    }, scope!, owner(request));
  }

  /** Guruhlar bo'yicha shu oy kim to'lagan, kim to'lamagan. */
  @Get('group-status')
  @Roles('superadmin', 'manager', 'head_manager', 'accountant', 'chief_accountant')
  groupStatus(@CurrentFilial() scope: FilialScope, @Req() request: AuthenticatedRequest, @Query('period') period?: string) {
    return this.payroll.groupStatus(period, scope, owner(request));
  }

  /** O'qituvchi yoki support o'z daromadini ko'radi: darslar ulushi, KPI va KPI tarixi. */
  @Get('teacher-earnings/me')
  @Roles('teacher', 'support_teacher')
  myEarnings(@Req() request: AuthenticatedRequest, @Query('period') period?: string) {
    return this.payroll.earnings(request.user!.sub, request.user!.role, period);
  }

  /** O'qituvchi oyliklari: o'quvchilar kelishilgan narxining foizi. */
  @Get('teacher-payroll')
  @Roles('superadmin', 'chief_accountant')
  teacherPayroll(@CurrentFilial() scope: FilialScope, @Query('period') period?: string) {
    return this.payroll.payroll(period, scope);
  }

  @Post('teacher-payroll/paid')
  @Roles('superadmin', 'chief_accountant')
  markTeacherPaid(@Body() dto: TeacherPayoutDto, @CurrentFilial() scope: FilialScope, @Req() request: AuthenticatedRequest) {
    return this.payroll.markPaid(dto.period, dto.userId, dto.kind, scope, request.user!.sub);
  }

  @Delete('teacher-payroll/paid')
  @Roles('superadmin', 'chief_accountant')
  unmarkTeacherPaid(@Query() dto: TeacherPayoutDto) {
    return this.payroll.unmarkPaid(dto.period, dto.userId, dto.kind);
  }

  @Put('teacher-payroll/groups/:groupId/students/:studentId')
  @Roles('superadmin')
  setTeacherShare(
    @Param('groupId', ParseIntPipe) groupId: number,
    @Param('studentId', ParseUUIDPipe) studentId: string,
    @Body() dto: SetTeacherShareDto,
    @CurrentFilial() scope: FilialScope,
  ) {
    return this.payroll.setShare(groupId, studentId, dto.pct, scope);
  }

  @Get('report')
  @Roles('superadmin', 'accountant', 'chief_accountant')
  @UseGuards(RateLimitGuard)
  @RateLimit(10, 60)
  async exportReport(
    @Req() request: AuthenticatedRequest,
    @Res({ passthrough: true }) response: Response,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @CurrentFilial() scope?: FilialScope,
  ) {
    const { buffer, filename } = await this.report.build(from, to, request.user!.sub, scope!, owner(request));
    response.set({
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'no-store',
    });
    return new StreamableFile(buffer);
  }

  @Get('summary')
  @Roles('superadmin', 'accountant', 'chief_accountant')
  summary(@CurrentFilial() scope: FilialScope, @Req() request: AuthenticatedRequest, @Query('months') months?: string) {
    const parsed = Math.floor(Number(months));
    return this.financeService.summary(parsed >= 1 && parsed <= 36 ? parsed : 12, scope, owner(request));
  }
}
