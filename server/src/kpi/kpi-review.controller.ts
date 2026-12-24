import { Body, Controller, Get, Param, ParseIntPipe, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsString, MaxLength, MinLength } from 'class-validator';
import { JwtAuthGuard, type AuthenticatedRequest } from '../auth/guards/jwt-auth.guard.js';
import { Roles } from '../auth/roles.js';
import { CurrentFilial } from '../filials/current-filial.js';
import type { FilialScope } from '../filials/filial-scope.js';
import { KpiReviewService } from './kpi-review.service.js';

class RevokeDto { @IsString() @MinLength(5, { message: 'Nima noto‘g‘ri ekanini yozing.' }) @MaxLength(500) reason: string }

@ApiTags('KPI review')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Roles('superadmin', 'chief_accountant', 'head_manager', 'head_teacher', 'examiner')
@Controller('kpi-review')
export class KpiReviewController {
  constructor(private readonly review: KpiReviewService) {}

  @Get()
  list(@Req() request: AuthenticatedRequest, @CurrentFilial() scope: FilialScope) {
    return this.review.list(request.user!, scope);
  }

  @Post(':id/revoke')
  revoke(@Param('id', ParseIntPipe) id: number, @Body() dto: RevokeDto, @Req() request: AuthenticatedRequest, @CurrentFilial() scope: FilialScope) {
    return this.review.revoke(id, dto.reason, request.user!, scope);
  }
}
