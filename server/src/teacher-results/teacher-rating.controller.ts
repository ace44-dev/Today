import { Controller, Get, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard, type AuthenticatedRequest } from '../auth/guards/jwt-auth.guard.js';
import { Roles } from '../auth/roles.js';
import { CurrentFilial } from '../filials/current-filial.js';
import type { FilialScope } from '../filials/filial-scope.js';
import { TeacherRatingService } from './teacher-rating.service.js';

@ApiTags('Teacher rating')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('teacher-rating')
export class TeacherRatingController {
  constructor(private readonly service: TeacherRatingService) {}

  @Get()
  @Roles('superadmin', 'head_manager', 'manager', 'head_teacher', 'teacher')
  rating(@Query('period') period: string, @CurrentFilial() scope: FilialScope) {
    return this.service.rating(period ?? '', scope);
  }

  @Get('group-retakes')
  @Roles('superadmin', 'head_manager', 'manager', 'head_teacher', 'teacher')
  groupRetakes(@Req() request: AuthenticatedRequest, @CurrentFilial() scope: FilialScope) {
    return this.service.groupRetakes(request.user!, scope);
  }
}
