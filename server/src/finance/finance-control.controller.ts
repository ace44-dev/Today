import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsNumber, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength } from 'class-validator';
import { JwtAuthGuard, type AuthenticatedRequest } from '../auth/guards/jwt-auth.guard.js';
import { Roles } from '../auth/roles.js';
import { CurrentFilial } from '../filials/current-filial.js';
import { FilialOwnedGuard } from '../filials/filial-owned.guard.js';
import type { FilialScope } from '../filials/filial-scope.js';
import { FinanceControlService } from './finance-control.service.js';

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

class CoverDto {
  @Type(() => Number) @IsInt() absentUserId: number;
  @IsOptional() @Type(() => Number) @IsInt() coverUserId?: number;
  @Matches(DATE) dateFrom: string;
  @Matches(DATE) dateTo: string;
  @IsOptional() @IsString() @MaxLength(300) reason?: string;
}
class HandoverDto {
  @Type(() => Number) @IsInt() toUserId: number;
  @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(1) @Max(100_000_000_000) amount: number;
  @IsOptional() @IsString() @MaxLength(300) note?: string;
}
class DecideDto {
  @IsIn(['confirmed', 'rejected']) decision: 'confirmed' | 'rejected';
  @IsOptional() @IsString() @MaxLength(300) note?: string;
}
class PayoutRightDto {
  @Type(() => Number) @IsInt() userId: number;
  @IsBoolean() enabled: boolean;
}
class PayoutDto {
  @Type(() => Number) @IsInt() userId: number;
  @Matches(MONTH) month: string;
  @IsIn(['advance', 'salary']) kind: 'advance' | 'salary';
  @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(1) @Max(100_000_000_000) amount: number;
  @IsIn(['cash', 'card']) method: 'cash' | 'card';
  @IsOptional() @IsString() @MaxLength(300) note?: string;
}
class CancelDto {
  @IsString() @MinLength(3) @MaxLength(300) reason: string;
}

const actorOf = (request: AuthenticatedRequest) => ({ userId: request.user!.sub, role: request.user!.role });

/** Pul nazorati: o'rniga ishlash, kassa (naqd pul topshirish) va oylik/avans berish. */
@ApiTags('Finance control')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, FilialOwnedGuard)
@Controller('finance')
export class FinanceControlController {
  constructor(private readonly control: FinanceControlService) {}

  @Get('covers')
  @Roles('superadmin', 'manager', 'head_manager', 'accountant', 'chief_accountant')
  covers(@CurrentFilial() scope: FilialScope, @Req() request: AuthenticatedRequest) {
    return Promise.all([this.control.listCovers(scope), this.control.colleagues(actorOf(request), scope)])
      .then(([items, colleagues]) => ({ items, colleagues }));
  }

  @Post('covers')
  @Roles('superadmin', 'manager', 'head_manager', 'accountant', 'chief_accountant')
  createCover(@Body() dto: CoverDto, @CurrentFilial() scope: FilialScope, @Req() request: AuthenticatedRequest) {
    return this.control.createCover(dto, actorOf(request), scope);
  }

  @Post('covers/:id/cancel')
  @Roles('superadmin', 'manager', 'head_manager', 'accountant', 'chief_accountant')
  cancelCover(@Param('id', ParseIntPipe) id: number, @Req() request: AuthenticatedRequest) {
    return this.control.cancelCover(id, actorOf(request));
  }

  @Get('cash/me')
  @Roles('superadmin', 'manager', 'head_manager', 'accountant', 'chief_accountant')
  myCash(@Req() request: AuthenticatedRequest) {
    return this.control.myCash(request.user!.sub);
  }

  @Post('cash/handovers')
  @Roles('manager', 'head_manager', 'accountant', 'chief_accountant')
  handover(@Body() dto: HandoverDto, @Req() request: AuthenticatedRequest) {
    return this.control.createHandover(request.user!.sub, dto);
  }

  @Post('cash/handovers/:id/decide')
  @Roles('superadmin', 'chief_accountant')
  decideHandover(@Param('id', ParseIntPipe) id: number, @Body() dto: DecideDto, @Req() request: AuthenticatedRequest) {
    return this.control.decideHandover(id, actorOf(request), dto.decision, dto.note);
  }

  @Get('cash/overview')
  @Roles('superadmin', 'chief_accountant')
  cashOverview(@CurrentFilial() scope: FilialScope, @Query('from') from?: string, @Query('to') to?: string) {
    return this.control.cashOverview(scope, from, to);
  }

  @Get('payout-rights')
  @Roles('superadmin', 'chief_accountant')
  payoutRights(@CurrentFilial() scope: FilialScope) {
    return this.control.payoutRights(scope);
  }

  @Patch('payout-rights')
  @Roles('superadmin', 'chief_accountant')
  setPayoutRight(@Body() dto: PayoutRightDto, @CurrentFilial() scope: FilialScope) {
    return this.control.setPayoutRight(dto.userId, dto.enabled, scope);
  }

  /** Yuqori paneldagi "mening oyim": KPI, jarimalar, oylik va qolgan summa (faqat o'zining). */
  @Get('my-month')
  @Roles('superadmin', 'manager', 'head_manager', 'accountant', 'chief_accountant', 'teacher', 'support_teacher', 'head_teacher', 'examiner', 'author',
    'hr', 'yurist', 'warehouse', 'sales', 'publisher', 'branch', 'project_manager')
  myMonth(@Req() request: AuthenticatedRequest) {
    return this.control.mySummary(request.user!.sub, request.user!.role);
  }

  @Get('payslips')
  @Roles('superadmin', 'accountant', 'chief_accountant')
  async payslips(@Query('month') month: string | undefined, @CurrentFilial() scope: FilialScope, @Req() request: AuthenticatedRequest) {
    const canPay = await this.control.canPay(actorOf(request));
    const data = await this.control.payslips(month, scope);
    return { ...data, canPay, payouts: await this.control.listPayouts(data.month, scope) };
  }

  @Post('payouts')
  @Roles('superadmin', 'accountant', 'chief_accountant')
  createPayout(@Body() dto: PayoutDto, @CurrentFilial() scope: FilialScope, @Req() request: AuthenticatedRequest) {
    return this.control.createPayout(actorOf(request), dto, scope);
  }

  @Post('payouts/:id/cancel')
  @Roles('superadmin', 'chief_accountant')
  cancelPayout(@Param('id', ParseIntPipe) id: number, @Body() dto: CancelDto, @Req() request: AuthenticatedRequest) {
    return this.control.cancelPayout(id, actorOf(request), dto.reason);
  }
}
