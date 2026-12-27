import { BadRequestException, Body, Controller, ForbiddenException, Get, Param, ParseIntPipe, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsIn, IsInt, IsNumber, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { JwtAuthGuard, type AuthenticatedRequest } from '../auth/guards/jwt-auth.guard.js';
import { Roles } from '../auth/roles.js';
import { CurrentFilial } from '../filials/current-filial.js';
import { FilialOwnedGuard } from '../filials/filial-owned.guard.js';
import type { FilialScope } from '../filials/filial-scope.js';
import { FinanceControlService } from './finance-control.service.js';
import { CreditsService } from './credits.service.js';

/** Avans so'ray oladigan (yoki kamida sababini ko'radigan) xodim rollari; planshet va o'quvchi chiqarilgan. */
const STAFF_ROLES = ['manager', 'head_manager', 'accountant', 'chief_accountant', 'teacher', 'support_teacher', 'head_teacher', 'examiner', 'author', 'hr',
  'yurist', 'warehouse', 'sales', 'publisher', 'branch'] as const;

class RequestDto {
  @Type(() => Number) @IsInt() @Min(10_000) @Max(1_000_000_000) amount: number;
  @Type(() => Number) @IsInt() @Min(1) @Max(36) months: number;
  @IsOptional() @IsString() @MaxLength(500) reason?: string;
}
class DecideDto {
  @IsIn(['approved', 'rejected']) decision: 'approved' | 'rejected';
  @IsOptional() @IsString() @MaxLength(500) note?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(10_000) @Max(1_000_000_000) amount?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(36) months?: number;
}
class DisburseDto { @IsIn(['cash', 'card']) method: 'cash' | 'card' }
class CancelDto { @IsOptional() @IsString() @MaxLength(500) reason?: string }
class ReviewDto {
  @IsIn(['approved', 'rejected']) decision: 'approved' | 'rejected';
  @IsOptional() @IsString() @MaxLength(500) note?: string;
}
class SettingsDto {
  @IsOptional() @IsArray() @ArrayMaxSize(40) @IsString({ each: true }) @MaxLength(30, { each: true }) disabledRoles?: string[];
  @IsOptional() @IsInt() @Min(0) @Max(120) minTenureMonths?: number;
  @IsOptional() @IsInt() @Min(0) @Max(100) maxFineShare?: number;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(-1_000_000_000) @Max(1_000_000_000) minKpi?: number;
  @IsOptional() @IsInt() @Min(1) @Max(36) maxMonths?: number;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.1) @Max(10) maxMultiplier?: number;
}

const actorOf = (request: AuthenticatedRequest) => ({ userId: request.user!.sub, role: request.user!.role });
const REVIEW_ROLES = ['superadmin', 'chief_accountant'] as const;

/** Avans / Qarz so'rovi: xodim so'raydi → Bosh moliyachi → Yoshulli tasdiqlaydi → moliyachi beradi, oylikdan avtomatik ushlanadi. */
@ApiTags('Credits')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, FilialOwnedGuard)
@Controller('credits')
export class CreditsController {
  constructor(private readonly credits: CreditsService, private readonly control: FinanceControlService) {}

  @Get('me')
  @Roles(...STAFF_ROLES)
  mine(@Req() request: AuthenticatedRequest) { return this.credits.myOverview(request.user!.sub); }

  @Post('requests')
  @Roles(...STAFF_ROLES)
  request(@Body() dto: RequestDto, @Req() request: AuthenticatedRequest) { return this.credits.request(request.user!.sub, dto); }

  @Get('settings')
  @Roles('superadmin')
  settings() { return this.credits.getSettings(); }

  @Put('settings')
  @Roles('superadmin')
  updateSettings(@Body() dto: SettingsDto, @Req() request: AuthenticatedRequest) { return this.credits.updateSettings(dto, actorOf(request)); }

  @Get('profiles')
  @Roles('superadmin')
  profiles(@CurrentFilial() scope: FilialScope) { return this.credits.profiles(scope); }

  @Get()
  @Roles(...REVIEW_ROLES)
  list(@CurrentFilial() scope: FilialScope, @Query('status') status?: string) { return this.credits.list(scope, status); }

  @Post(':id/review')
  @Roles('chief_accountant')
  async review(@Param('id', ParseIntPipe) id: number, @Body() dto: ReviewDto, @CurrentFilial() scope: FilialScope, @Req() request: AuthenticatedRequest) {
    await this.credits.assertInScope(id, scope);
    return this.credits.review(id, actorOf(request), dto);
  }

  @Post(':id/decide')
  @Roles('superadmin')
  async decide(@Param('id', ParseIntPipe) id: number, @Body() dto: DecideDto, @CurrentFilial() scope: FilialScope, @Req() request: AuthenticatedRequest) {
    await this.credits.assertInScope(id, scope);
    return this.credits.decide(id, actorOf(request), dto);
  }

  @Post(':id/disburse')
  @Roles('superadmin', 'chief_accountant', 'accountant')
  async disburse(@Param('id', ParseIntPipe) id: number, @Body() dto: DisburseDto, @CurrentFilial() scope: FilialScope, @Req() request: AuthenticatedRequest) {
    const actor = actorOf(request);
    if (!(await this.control.canPay(actor))) throw new ForbiddenException('Avans beriş huquqingiz yöq. Uni Yoshulli yoki Bosh moliyaçi beradi.');
    await this.credits.assertInScope(id, scope);
    return this.credits.disburse(id, actor, dto.method, async (amount) => {
      if (dto.method === 'cash' && actor.role !== 'superadmin') {
        const cash = await this.control.cashOf(actor.userId);
        if (amount > cash.balance + 0.001) {
          throw new BadRequestException(`Kassangizda ${cash.balance.toLocaleString('ru-RU')} söm bor: naqd pul yetmaydi`);
        }
      }
    });
  }

  @Post(':id/cancel')
  @Roles('superadmin', ...STAFF_ROLES)
  cancel(@Param('id', ParseIntPipe) id: number, @Body() dto: CancelDto, @Req() request: AuthenticatedRequest) {
    return this.credits.cancel(id, actorOf(request), dto.reason ?? '');
  }
}
