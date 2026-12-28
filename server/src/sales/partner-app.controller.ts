import { Body, Controller, ForbiddenException, Get, Headers, Post, Put, UnauthorizedException, UseGuards } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';
import { RateLimit, RateLimitGuard } from '../common/rate-limit.guard.js';
import { verifyInitData } from '../telegram/init-data.js';
import { partnerSiteLink } from './partner-bot-logic.js';
import { PartnersService } from './partners.service.js';
import { SalesService } from './sales.service.js';

class PartnerChildDto {
  @IsString() @MinLength(2) @MaxLength(80) firstName: string;
  @IsOptional() @IsString() @MaxLength(80) lastName?: string;
  @IsOptional() @IsString() @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'Tuğilgan sana noto‘ğri.' }) birthDate?: string;
  @IsOptional() @IsString() @MaxLength(150) course?: string;
}
class PartnerLeadDto {
  @IsString() @MinLength(7) @MaxLength(30) phone: string;
  @IsOptional() @IsString() @MaxLength(30) extraPhone?: string;
  @IsOptional() @IsString() @MaxLength(120) parentName?: string;
  @IsOptional() @IsString() @MaxLength(1000) note?: string;
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(5) @ValidateNested({ each: true }) @Type(() => PartnerChildDto) children: PartnerChildDto[];
  /** Qaysi filialga va qaysi oyda kelmoqchi. */
  @Type(() => Number) @IsInt({ message: 'Filialni tanlang.' }) filialId: number;
  @IsString() @Matches(/^\d{4}-(0[1-9]|1[0-2])$/, { message: 'Qaysi oyda kelişini tanlang.' }) month: string;
}
class PartnerProfileDto {
  @IsString() @MinLength(3) @MaxLength(160) fullName: string;
  @Type(() => Number) @IsInt() @Min(1930) @Max(2030) birthYear: number;
  @IsString() @MinLength(2) @MaxLength(200) address: string;
  @IsString() @MinLength(2) @MaxLength(120) profession: string;
  @IsString() @MinLength(2) @MaxLength(160) workplace: string;
}

/**
 * Hamkor Mini App (@todayhamkorbot ichida). Login yo'q: har so'rov Telegram imzolagan initData bilan keladi,
 * hamkor esa Telegram id orqali topiladi (botda raqamini ulagan bo'lishi kerak).
 */
@ApiTags('Sales')
@Controller('telegram/partner')
export class PartnerAppController {
  constructor(private readonly config: ConfigService, private readonly partners: PartnersService, private readonly sales: SalesService, private readonly db: DataSource) {}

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
    const [filials, courses] = await Promise.all([
      this.db.query(`SELECT id, name FROM filials WHERE is_active ORDER BY id`) as Promise<{ id: number; name: string }[]>,
      this.db.query(`SELECT name FROM exam_subjects WHERE is_active ORDER BY sort, name`) as Promise<{ name: string }[]>,
    ]);
    return {
      fullName: partner.fullName,
      profile: { birthYear: partner.birthYear, address: partner.address, profession: partner.profession, workplace: partner.workplace },
      // Hamkorlik anketasi to'ldirilmagan bo'lsa, ilova avval shuni so'raydi.
      needsProfile: !partner.birthYear || !partner.address || !partner.profession || !partner.workplace,
      filials, courses: courses.map((c) => c.name),
      link: partnerSiteLink(this.config.get<string>('PUBLIC_SITE_URL'), partner.slug),
      reward: summary.reward,
      wallet: summary.wallet,
      funnel: summary.funnel,
    };
  }

  @Put('profile')
  @UseGuards(RateLimitGuard)
  @RateLimit(10, 60)
  async profile(@Body() dto: PartnerProfileDto, @Headers('x-telegram-init-data') initData?: string) {
    const partner = await this.partnerOf(initData);
    return this.partners.saveProfile(partner.id, dto);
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
