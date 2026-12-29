import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsArray, IsBoolean, IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength, ValidateIf, ValidateNested } from 'class-validator';
import { JwtAuthGuard, type AuthenticatedRequest } from '../auth/guards/jwt-auth.guard.js';
import { APP_ROLES, Roles } from '../auth/roles.js';
import { RateLimit, RateLimitGuard } from '../common/rate-limit.guard.js';
import { PartnersService } from './partners.service.js';

class SignupDto {
  @IsString() @MinLength(3) @MaxLength(160) fullName: string;
  @IsString() @MinLength(7) @MaxLength(30) phone: string;
  @IsOptional() @IsString() @MaxLength(1000) about?: string;
}
class PartnerPatchDto {
  @IsOptional() @IsIn(['new', 'contacted']) status?: 'new' | 'contacted';
  @IsOptional() @IsBoolean() isActive?: boolean;
  /** Faqat Yoshulli: hamkorga alohida mukofot; null — umumiy summaga qaytish. */
  @IsOptional() @ValidateIf((_, value) => value !== null) @IsInt() @Min(0) @Max(100_000_000) rewardAmount?: number | null;
}
class PayDto { @IsIn(['cash', 'card']) method: 'cash' | 'card' }
class RuleDto {
  @IsIn(['sales_enrolled', 'sales_enrolled_partner']) key: string;
  @IsInt() @Min(0) @Max(100_000_000) amount: number;
  @IsBoolean() active: boolean;
}
class SettingsDto {
  @IsOptional() @IsInt() @Min(5) @Max(1440) missedGraceMin?: number;
  @IsOptional() @IsInt() @Min(0) @Max(100_000_000) missedFine?: number;
  @IsOptional() @IsInt() @Min(0) @Max(100_000_000) partnerReward?: number;
  @IsOptional() @IsArray() @ValidateNested({ each: true }) @Type(() => RuleDto) rules?: RuleDto[];
}

/** "Bizlar bilan hamkorlik": ochiq anketa va har kim o'z profilidagi hamkor kartasi. */
@ApiTags('Partners')
@Controller('partners')
export class PartnersController {
  constructor(private readonly partners: PartnersService, private readonly config: ConfigService) {}

  /** Saytdagi "Bizlar bilan hamkorlik" sahifasi uchun: hamkor ro'yxatdan o'tadigan Telegram bot havolasi. */
  @Get('public/bot')
  bot() {
    const username = (this.config.get<string>('TELEGRAM_PARTNER_BOT_USERNAME') ?? '').trim().replace(/^@/, '');
    return { url: /^[A-Za-z0-9_]{5,32}$/.test(username) ? `https://t.me/${username}` : null };
  }

  @Post('public')
  @UseGuards(RateLimitGuard)
  @RateLimit(5, 60)
  signup(@Body() dto: SignupDto) { return this.partners.publicSignup(dto); }

  @Get('me')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Roles(...APP_ROLES)
  me(@Req() request: AuthenticatedRequest) { return this.partners.me(request.user!); }
}

@ApiTags('Partners')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('sales')
export class SalesPartnersController {
  constructor(private readonly partners: PartnersService) {}

  @Get('partners')
  @Roles('superadmin', 'sales')
  list(@Query('kind') kind?: string) { return this.partners.list(kind); }

  @Patch('partners/:id')
  @Roles('superadmin', 'sales')
  patch(@Param('id', ParseIntPipe) id: number, @Body() dto: PartnerPatchDto, @Req() request: AuthenticatedRequest) {
    return this.partners.setStatus(id, dto, request.user!.role);
  }

  @Get('partner-rewards')
  @Roles('superadmin', 'accountant', 'chief_accountant')
  rewards(@Query('unpaid') unpaid?: string) { return this.partners.rewards(unpaid === '1'); }

  /** Hamkor mukofotini faqat bosh moliyachi (va Yoshulli) beradi; oddiy moliyachi ro'yxatni ko'radi. */
  @Post('partner-rewards/:id/pay')
  @Roles('superadmin', 'chief_accountant')
  pay(@Param('id', ParseIntPipe) id: number, @Req() request: AuthenticatedRequest, @Body() dto: PayDto) {
    return this.partners.payReward(id, request.user!, dto.method);
  }

  @Get('settings')
  @Roles('superadmin', 'sales')
  settings() { return this.partners.settings(); }

  @Put('settings')
  @Roles('superadmin')
  saveSettings(@Body() dto: SettingsDto) { return this.partners.saveSettings(dto); }
}
