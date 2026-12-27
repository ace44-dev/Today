import { Body, Controller, ForbiddenException, Get, Headers, Post, UnauthorizedException, UseGuards } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsOptional, IsString, Matches, MaxLength, MinLength, ValidateNested } from 'class-validator';
import { RateLimit, RateLimitGuard } from '../common/rate-limit.guard.js';
import { verifyInitData } from '../telegram/init-data.js';
import { partnerSiteLink } from './partner-bot-logic.js';
import { PartnersService } from './partners.service.js';
import { SalesService } from './sales.service.js';

class PartnerChildDto {
  @IsString() @MinLength(2) @MaxLength(80) firstName: string;
  @IsOptional() @IsString() @MaxLength(80) lastName?: string;
  @IsString() @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'Tuğilgan sanani kiriting.' }) birthDate: string;
  @IsOptional() @IsString() @MaxLength(150) course?: string;
}
class PartnerLeadDto {
  @IsString() @MinLength(7) @MaxLength(30) phone: string;
  @IsOptional() @IsString() @MaxLength(30) extraPhone?: string;
  @IsOptional() @IsString() @MaxLength(120) parentName?: string;
  @IsOptional() @IsString() @MaxLength(1000) note?: string;
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(5) @ValidateNested({ each: true }) @Type(() => PartnerChildDto) children: PartnerChildDto[];
}

/**
 * Hamkor Mini App (@todayhamkorbot ichida). Login yo'q: har so'rov Telegram imzolagan initData bilan keladi,
 * hamkor esa Telegram id orqali topiladi (botda raqamini ulagan bo'lishi kerak).
 */
@ApiTags('Sales')
@Controller('telegram/partner')
export class PartnerAppController {
  constructor(private readonly config: ConfigService, private readonly partners: PartnersService, private readonly sales: SalesService) {}

  private async partnerOf(initData: string | undefined) {
    const token = this.config.get<string>('TELEGRAM_PARTNER_BOT_TOKEN');
    if (!token) throw new UnauthorizedException('Hamkor bot ulanmagan.');
    const telegramUserId = verifyInitData(initData ?? '', token);
    const partner = await this.partners.byTelegram(telegramUserId);
    if (!partner) throw new UnauthorizedException('Avval botda «Raqamni ulaşiş» tugmasini bosing.');
    if (!partner.isActive) throw new ForbiddenException('Hamkorligingiz töxtatilgan. Sotuv bölimi bilan boğlaning.');
    return partner;
  }

  @Get('me')
  async me(@Headers('x-telegram-init-data') initData?: string) {
    const partner = await this.partnerOf(initData);
    const summary = await this.partners.botSummary(partner.id);
    return {
      fullName: partner.fullName,
      link: partnerSiteLink(this.config.get<string>('PUBLIC_SITE_URL'), partner.slug),
      reward: summary.reward,
      wallet: summary.wallet,
      funnel: summary.funnel,
    };
  }

  @Get('leads')
  async leads(@Headers('x-telegram-init-data') initData?: string) {
    const partner = await this.partnerOf(initData);
    return this.partners.partnerLeads(partner.id);
  }

  @Post('leads')
  @UseGuards(RateLimitGuard)
  @RateLimit(10, 60)
  async create(@Body() dto: PartnerLeadDto, @Headers('x-telegram-init-data') initData?: string) {
    const partner = await this.partnerOf(initData);
    return this.sales.createPartnerLead(partner.slug, dto);
  }
}
