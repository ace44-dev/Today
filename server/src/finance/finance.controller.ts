import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  JwtAuthGuard,
  type AuthenticatedRequest,
} from '../auth/guards/jwt-auth.guard.js';
import { Roles } from '../auth/roles.js';
import { parsePage } from '../common/pagination.js';
import { CreateExpenseDto, CreatePaymentDto } from './finance.dto.js';
import { FinanceService } from './finance.service.js';

@ApiTags('Finance')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('finance')
export class FinanceController {
  constructor(private readonly financeService: FinanceService) {}

  @Get('payments')
  @Roles('superadmin', 'manager', 'accountant')
  listPayments(
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('q') q?: string,
    @Query('method') method?: string,
    @Query('groupId') groupId?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    const group = Math.floor(Number(groupId));
    return this.financeService.listPayments(from, to, {
      q,
      method,
      groupId: group >= 1 ? group : undefined,
      paging: parsePage(page, pageSize),
    });
  }

  @Post('payments')
  @Roles('superadmin', 'manager', 'accountant')
  createPayment(@Body() dto: CreatePaymentDto, @Req() request: AuthenticatedRequest) {
    return this.financeService.createPayment(dto, request.user!.sub);
  }

  @Delete('payments/:id')
  @Roles('superadmin')
  deletePayment(@Param('id', ParseIntPipe) id: number) {
    return this.financeService.deletePayment(id);
  }

  @Get('expenses')
  @Roles('superadmin', 'accountant')
  listExpenses(
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('q') q?: string,
    @Query('category') category?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    return this.financeService.listExpenses(from, to, { q, category, paging: parsePage(page, pageSize) });
  }

  @Post('expenses')
  @Roles('superadmin', 'accountant')
  createExpense(@Body() dto: CreateExpenseDto, @Req() request: AuthenticatedRequest) {
    return this.financeService.createExpense(dto, request.user!.sub);
  }

  @Delete('expenses/:id')
  @Roles('superadmin')
  deleteExpense(@Param('id', ParseIntPipe) id: number) {
    return this.financeService.deleteExpense(id);
  }

  @Get('debts')
  @Roles('superadmin', 'manager', 'yurist', 'accountant')
  debts(
    @Query('groupId') groupId?: string,
    @Query('q') q?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    const parsed = Math.floor(Number(groupId));
    return this.financeService.debts(parsed >= 1 ? parsed : undefined, {
      q,
      paging: parsePage(page, pageSize),
    });
  }

  @Get('summary')
  @Roles('superadmin', 'accountant')
  summary(@Query('months') months?: string) {
    const parsed = Math.floor(Number(months));
    return this.financeService.summary(parsed >= 1 && parsed <= 36 ? parsed : 12);
  }
}
