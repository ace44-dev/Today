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
import { CreateExpenseDto, CreatePaymentDto } from './finance.dto.js';
import { FinanceService } from './finance.service.js';

@ApiTags('Finance')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('finance')
export class FinanceController {
  constructor(private readonly financeService: FinanceService) {}

  @Get('payments')
  @Roles('admin', 'manager')
  listPayments(@Query('from') from?: string, @Query('to') to?: string) {
    return this.financeService.listPayments(from, to);
  }

  @Post('payments')
  @Roles('admin', 'manager')
  createPayment(@Body() dto: CreatePaymentDto, @Req() request: AuthenticatedRequest) {
    return this.financeService.createPayment(dto, request.user!.sub);
  }

  @Delete('payments/:id')
  @Roles('admin')
  deletePayment(@Param('id', ParseIntPipe) id: number) {
    return this.financeService.deletePayment(id);
  }

  @Get('expenses')
  @Roles('admin')
  listExpenses(@Query('from') from?: string, @Query('to') to?: string) {
    return this.financeService.listExpenses(from, to);
  }

  @Post('expenses')
  @Roles('admin')
  createExpense(@Body() dto: CreateExpenseDto, @Req() request: AuthenticatedRequest) {
    return this.financeService.createExpense(dto, request.user!.sub);
  }

  @Delete('expenses/:id')
  @Roles('admin')
  deleteExpense(@Param('id', ParseIntPipe) id: number) {
    return this.financeService.deleteExpense(id);
  }

  @Get('debts')
  @Roles('admin', 'manager')
  debts(@Query('groupId') groupId?: string) {
    const parsed = Math.floor(Number(groupId));
    return this.financeService.debts(parsed >= 1 ? parsed : undefined);
  }

  @Get('summary')
  @Roles('admin')
  summary(@Query('months') months?: string) {
    const parsed = Math.floor(Number(months));
    return this.financeService.summary(parsed >= 1 && parsed <= 36 ? parsed : 12);
  }
}
