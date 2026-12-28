import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseIntPipe, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard, type AuthenticatedRequest } from '../auth/guards/jwt-auth.guard.js';
import { Roles } from '../auth/roles.js';
import { RateLimit, RateLimitGuard } from '../common/rate-limit.guard.js';
import { CurrentFilial } from '../filials/current-filial.js';
import type { FilialScope } from '../filials/filial-scope.js';
import { UpdateApplicationDto, VacancyApplyDto } from './dto/application.dto.js';
import { HrApplicationsService } from './hr-applications.service.js';

/** Ochiq: ishga kirish arizasi (QR kod orqali). Login yo'q, so'rovlar soni cheklangan. */
@ApiTags('Vakansiya')
@Controller('public/vacancy')
export class HrPublicVacancyController {
  constructor(private readonly applications: HrApplicationsService) {}

  @Get('form')
  form() { return this.applications.publicForm(); }

  @Post('apply')
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(RateLimitGuard)
  @RateLimit(30, 3600)
  apply(@Body() dto: VacancyApplyDto) { return this.applications.applyAnketa(dto); }
}

/** HR: kelgan arizalar. */
@ApiTags('HR arizalar')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Roles('superadmin', 'hr')
@Controller('hr/applications')
export class HrApplicationsController {
  constructor(private readonly applications: HrApplicationsService) {}

  @Get()
  list(@CurrentFilial() scope: FilialScope, @Query('status') status?: string, @Query('q') q?: string) {
    return this.applications.list({ status: ['new', 'review', 'invited', 'rejected'].includes(status ?? '') ? status : undefined, q }, scope);
  }

  @Patch(':id')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateApplicationDto, @Req() request: AuthenticatedRequest, @CurrentFilial() scope: FilialScope) {
    return this.applications.update(id, dto, request.user!.sub, scope);
  }

  @Post(':id/invite')
  @HttpCode(HttpStatus.OK)
  invite(@Param('id', ParseIntPipe) id: number, @Req() request: AuthenticatedRequest, @CurrentFilial() scope: FilialScope, @Body() body?: { positionId?: number }) {
    const positionId = Number(body?.positionId);
    return this.applications.invite(id, request.user!.sub, scope, Number.isInteger(positionId) && positionId > 0 ? positionId : null);
  }
}
