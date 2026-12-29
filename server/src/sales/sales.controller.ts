import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsIn, IsInt, IsISO8601, IsOptional, IsString, IsUUID, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';
import { JwtAuthGuard, type AuthenticatedRequest } from '../auth/guards/jwt-auth.guard.js';
import { Roles } from '../auth/roles.js';
import { RateLimit, RateLimitGuard } from '../common/rate-limit.guard.js';
import { CALL_RESULTS, CAMPAIGN_CHANNELS, SalesService, type CallResult } from './sales.service.js';

class ChildDto {
  @IsString() @MinLength(2) @MaxLength(80) firstName: string;
  @IsOptional() @IsString() @MaxLength(80) lastName?: string;
  @IsOptional() @IsString() @MaxLength(10) birthDate?: string;
  @IsOptional() @IsString() @MaxLength(150) course?: string;
}
class LeadDto {
  @IsString() @MinLength(7) @MaxLength(30) phone: string;
  @IsOptional() @IsString() @MaxLength(30) extraPhone?: string;
  @IsOptional() @IsString() @MaxLength(120) parentName?: string;
  @IsOptional() @IsString() @MaxLength(40) campaign?: string;
  @IsOptional() @IsString() @MaxLength(40) partner?: string;
  @IsOptional() @IsString() @MaxLength(1000) note?: string;
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(5) @ValidateNested({ each: true }) @Type(() => ChildDto) children: ChildDto[];
}
class CallDto {
  @IsIn(CALL_RESULTS) result: CallResult;
  @IsOptional() @IsString() @MaxLength(2000) note?: string;
  @IsOptional() @IsISO8601() callbackAt?: string;
  @IsOptional() @IsInt() @Min(1) filialId?: number;
}
class AssignDto { @IsOptional() @IsInt() @Min(1) assigneeId?: number | null }
class LinkDto { @IsUUID() studentId: string }
class CampaignDto {
  @IsString() @MinLength(2) @MaxLength(120) name: string;
  @IsIn(CAMPAIGN_CHANNELS) channel: string;
  @IsOptional() @IsString() @MaxLength(150) course?: string;
}
class ActiveDto { @IsBoolean() isActive: boolean }

/** Ochiq forma: saytdagi "Kursga yozilish" va reklama havolalari. */
@ApiTags('Sales')
@Controller('sales/public')
export class SalesPublicController {
  constructor(private readonly sales: SalesService) {}

  @Post('leads')
  @UseGuards(RateLimitGuard)
  @RateLimit(5, 60)
  create(@Body() dto: LeadDto) { return this.sales.createPublic(dto); }

  @Get('campaigns/:slug')
  campaign(@Param('slug') slug: string) { return this.sales.publicCampaign(slug); }
}

@ApiTags('Sales')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Roles('superadmin', 'sales')
@Controller('sales')
export class SalesController {
  constructor(private readonly sales: SalesService) {}

  @Get('leads')
  list(@Req() request: AuthenticatedRequest, @Query('status') status?: string, @Query('mine') mine?: string, @Query('pool') pool?: string, @Query('q') q?: string, @Query('due') due?: string, @Query('partner') partner?: string) {
    return this.sales.list(request.user!, { status, mine: mine === '1', pool: pool === '1', q, due: due === '1', partner: partner === '1' ? true : partner === '0' ? false : undefined });
  }

  @Post('leads')
  createManual(@Req() request: AuthenticatedRequest, @Body() dto: LeadDto) { return this.sales.createManual(request.user!, dto); }

  @Get('leads/:id')
  detail(@Param('id', ParseIntPipe) id: number, @Req() request: AuthenticatedRequest) { return this.sales.detail(id, request.user!); }

  @Post('leads/:id/calls')
  call(@Param('id', ParseIntPipe) id: number, @Req() request: AuthenticatedRequest, @Body() dto: CallDto) { return this.sales.addCall(id, request.user!, dto); }

  @Roles('superadmin')
  @Patch('leads/:id/assign')
  assign(@Param('id', ParseIntPipe) id: number, @Body() dto: AssignDto) { return this.sales.assign(id, dto.assigneeId ?? null); }

  @Get('staff')
  staff() { return this.sales.staff(); }

  /** Yoshulli uchun "Sotuv bo'limi": lid → uchrashuv → keldi → to'ladi, filial, sotuvchi, manba va havola bo'yicha. */
  @Roles('superadmin', 'head_manager')
  @Get('overview')
  overview(@Query('from') from?: string, @Query('to') to?: string) { return this.sales.overview(from, to); }

  /** Yoshulli: bugun qo'ng'iroq qilinishi kerak lidlar (sotuvchi bo'yicha) va ularga eslatma. */
  @Roles('superadmin', 'head_manager')
  @Get('due-today')
  dueToday() { return this.sales.dueToday(); }

  @Roles('superadmin', 'head_manager')
  @Post('remind/:userId')
  remind(@Param('userId', ParseIntPipe) userId: number) { return this.sales.remindDue(userId); }

  @Get('campaigns')
  campaigns() { return this.sales.campaigns(); }

  @Post('campaigns')
  createCampaign(@Req() request: AuthenticatedRequest, @Body() dto: CampaignDto) { return this.sales.createCampaign(request.user!, dto); }

  @Patch('campaigns/:id')
  setActive(@Param('id', ParseIntPipe) id: number, @Body() dto: ActiveDto) { return this.sales.setCampaignActive(id, dto.isActive); }
}

/** Aniq topilmagan leadni o'quvchiga bog'lash: menejer yoki superadmin (sotuvchi o'zi emas). */
@ApiTags('Sales')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Roles('superadmin', 'manager', 'head_manager')
@Controller('sales/link')
export class SalesLinkController {
  constructor(private readonly sales: SalesService) {}

  @Get('expected')
  expected(@Req() request: AuthenticatedRequest) { return this.sales.expectedVisits(request.user!); }

  @Post(':id/arrived')
  arrived(@Param('id', ParseIntPipe) id: number, @Req() request: AuthenticatedRequest) { return this.sales.markArrived(id, request.user!); }

  @Get(':id/prefill')
  prefill(@Param('id', ParseIntPipe) id: number, @Req() request: AuthenticatedRequest) { return this.sales.visitPrefill(id, request.user!); }

  @Get(':id/candidates')
  candidates(@Param('id', ParseIntPipe) id: number, @Req() request: AuthenticatedRequest) { return this.sales.candidates(id, request.user!); }

  @Post(':id')
  link(@Param('id', ParseIntPipe) id: number, @Req() request: AuthenticatedRequest, @Body() dto: LinkDto) {
    return this.sales.link(id, dto.studentId, request.user!);
  }
}
