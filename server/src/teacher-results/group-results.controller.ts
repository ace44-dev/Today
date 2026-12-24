import { Body, Controller, Get, Param, ParseIntPipe, Post, Put, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard, type AuthenticatedRequest } from '../auth/guards/jwt-auth.guard.js';
import { Roles } from '../auth/roles.js';
import { CurrentFilial } from '../filials/current-filial.js';
import type { FilialScope } from '../filials/filial-scope.js';
import { ConfirmAbsentDto, MarkAbsentDto, SaveResultRuleDto } from './teacher-results.dto.js';
import { GroupResultsService } from './group-results.service.js';

@ApiTags('Group results')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('group-results')
export class GroupResultsController {
  constructor(private readonly service: GroupResultsService) {}

  @Get()
  @Roles('superadmin', 'manager', 'head_manager', 'head_teacher', 'teacher', 'support_teacher')
  list(@Req() request: AuthenticatedRequest, @CurrentFilial() scope: FilialScope) {
    return this.service.list(request.user!, scope);
  }

  @Get('rules')
  @Roles('superadmin', 'manager', 'head_manager', 'head_teacher')
  rules() {
    return this.service.rules();
  }

  @Put('rules/:subject')
  @Roles('superadmin')
  saveRule(@Param('subject') subject: string, @Body() dto: SaveResultRuleDto, @Req() request: AuthenticatedRequest) {
    return this.service.saveRule(decodeURIComponent(subject), dto, request.user!);
  }

  @Post('groups/:groupId/end')
  @Roles('superadmin', 'manager', 'head_manager')
  endGroup(@Param('groupId', ParseIntPipe) groupId: number, @Req() request: AuthenticatedRequest, @CurrentFilial() scope: FilialScope) {
    return this.service.endGroup(groupId, request.user!, scope);
  }

  @Post(':id/absent')
  @Roles('teacher', 'support_teacher')
  markAbsent(@Param('id', ParseIntPipe) id: number, @Body() dto: MarkAbsentDto, @Req() request: AuthenticatedRequest) {
    return this.service.markAbsent(id, dto.reason, request.user!);
  }

  @Post(':id/confirm')
  @Roles('superadmin', 'manager', 'head_manager')
  confirm(@Param('id', ParseIntPipe) id: number, @Body() dto: ConfirmAbsentDto, @Req() request: AuthenticatedRequest, @CurrentFilial() scope: FilialScope) {
    return this.service.confirmAbsent(id, dto.approve, dto.note, request.user!, scope);
  }
}
