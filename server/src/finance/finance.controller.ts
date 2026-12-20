import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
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
import { CreateExpenseDto, CreatePaymentDto, SetFinanceTargetDto } from './finance.dto.js';
import { FinanceReportService } from './finance-report.service.js';
import { FinanceService } from './finance.service.js';

@ApiTags('Finance')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('finance')
export class FinanceController {
  constructor(
    private readonly financeService: FinanceService,
    private readonly report: FinanceReportService,
  ) {}

  @Get('payments')
  @Roles('superadmin', 'manager', 'accountant')
  async listPayments(
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('q') q?: string,
    @Query('method') method?: string,
    @Query('groupId') groupId?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
    @Req() request?: AuthenticatedRequest,
  ) {
    const group = Math.floor(Number(groupId));
    return this.financeService.listPayments(from, to, {
      q,
      method,
      filialId: await this.financeService.scopeFor(request!.user!),
      groupId: group >= 1 ? group : undefined,
      paging: parsePage(page, pageSize),
    });
  }

  @Post('payments')
  @Roles('superadmin', 'manager', 'accountant')
  async createPayment(@Body() dto: CreatePaymentDto, @Req() request: AuthenticatedRequest) {
    return this.financeService.createPayment(dto, request.user!.sub, await this.financeService.scopeFor(request.user!));
  }

  @Delete('payments/:id')
  @Roles('superadmin')
  deletePayment(@Param('id', ParseIntPipe) id: number) {
    return this.financeService.deletePayment(id);
  }

  @Get('expenses')
  @Roles('superadmin', 'accountant')
  async listExpenses(
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('q') q?: string,
    @Query('category') category?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
    @Req() request?: AuthenticatedRequest,
  ) {
    return this.financeService.listExpenses(from, to, { q, category, filialId: await this.financeService.scopeFor(request!.user!), paging: parsePage(page, pageSize) });
  }

  @Post('expenses')
  @Roles('superadmin', 'accountant')
  async createExpense(@Body() dto: CreateExpenseDto, @Req() request: AuthenticatedRequest) {
    return this.financeService.createExpense(dto, request.user!.sub, await this.financeService.scopeFor(request.user!));
  }

  @Delete('expenses/:id')
  @Roles('superadmin')
  deleteExpense(@Param('id', ParseIntPipe) id: number) {
    return this.financeService.deleteExpense(id);
  }

  @Get('first-month')
  @Roles('superadmin', 'accountant')
  firstMonthPending() {
    return this.financeService.firstMonthPending();
  }

  @Post('first-month')
  @Roles('superadmin', 'accountant')
  setFirstMonth(@Body() body: { studentId?: string; groupId?: number; amount?: number }, @Req() request: AuthenticatedRequest) {
    const groupId = Number(body?.groupId);
    const amount = Number(body?.amount);
    if (typeof body?.studentId !== 'string' || !/^[0-9a-f-]{36}$/i.test(body.studentId) || !Number.isInteger(groupId)) {
      throw new BadRequestException('Öquvçi va guruh notöğri.');
    }
    return this.financeService.setFirstMonthFee(body.studentId, groupId, amount, request.user!.sub);
  }

  @Get('debts')
  @Roles('superadmin', 'manager', 'yurist', 'accountant')
  async debts(
    @Query('groupId') groupId?: string,
    @Query('q') q?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
    @Req() request?: AuthenticatedRequest,
  ) {
    const parsed = Math.floor(Number(groupId));
    return this.financeService.debts(parsed >= 1 ? parsed : undefined, {
      q,
      filialId: await this.financeService.scopeFor(request!.user!),
      paging: parsePage(page, pageSize),
    });
  }

  @Get('report')
  @Roles('superadmin', 'accountant')
  @UseGuards(RateLimitGuard)
  @RateLimit(10, 60)
  async exportReport(
    @Req() request: AuthenticatedRequest,
    @Res({ passthrough: true }) response: Response,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    const { buffer, filename } = await this.report.build(from, to, request.user!.sub, await this.financeService.scopeFor(request.user!));
    response.set({
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'no-store',
    });
    return new StreamableFile(buffer);
  }

  @Get('summary')
  @Roles('superadmin', 'accountant')
  async summary(@Query('months') months?: string, @Req() request?: AuthenticatedRequest) {
    const parsed = Math.floor(Number(months));
    return this.financeService.summary(parsed >= 1 && parsed <= 36 ? parsed : 12, await this.financeService.scopeFor(request!.user!));
  }

  // ---- Filiallar bo'yicha reja, mukofot (KPI) va kunlik jadval ----

  @Get('filials')
  @Roles('superadmin', 'accountant')
  async filials(@Req() request: AuthenticatedRequest) {
    return this.financeService.filials(await this.financeService.scopeFor(request.user!));
  }

  @Get('plan')
  @Roles('superadmin', 'accountant')
  plan(@Req() request: AuthenticatedRequest, @Query('period') period?: string) {
    return this.financeService.planOverview(period, request.user!);
  }

  @Put('plan/:userId')
  @Roles('superadmin')
  setPlan(@Param('userId', ParseIntPipe) userId: number, @Body() dto: SetFinanceTargetDto) {
    return this.financeService.setTarget(userId, dto);
  }

  @Get('daily')
  @Roles('superadmin', 'accountant')
  async daily(@Req() request: AuthenticatedRequest, @Query('period') period?: string, @Query('filialId') filialId?: string) {
    const scope = await this.financeService.scopeFor(request.user!);
    const wanted = Math.floor(Number(filialId));
    return this.financeService.dailyTable(period, scope ?? (wanted >= 1 ? wanted : undefined));
  }
}
