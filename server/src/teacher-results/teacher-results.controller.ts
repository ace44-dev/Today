import { CurrentFilial } from '../filials/current-filial.js';
import { FilialOwned, FilialOwnedGuard } from '../filials/filial-owned.guard.js';
import type { FilialScope } from '../filials/filial-scope.js';
import { Body, Controller, Get, Param, ParseIntPipe, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard, type AuthenticatedRequest } from '../auth/guards/jwt-auth.guard.js';
import { Roles } from '../auth/roles.js';
import { CreateTeacherResultDto, FlagResultDto } from './teacher-results.dto.js';
import { TeacherResultsService } from './teacher-results.service.js';

@ApiTags('Teacher results')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, FilialOwnedGuard)
@Controller('teacher-results')
export class TeacherResultsController {
  constructor(private readonly results: TeacherResultsService) {}

  @Get()
  @Roles('superadmin', 'manager', 'head_manager', 'teacher', 'head_teacher')
  list(@Req() request: AuthenticatedRequest, @CurrentFilial() scope: FilialScope) {
    return this.results.list(request.user!, scope);
  }

  @Post()
  @Roles('teacher')
  create(@Body() dto: CreateTeacherResultDto, @Req() request: AuthenticatedRequest) {
    return this.results.create(dto, request.user!);
  }

  @Post('warnings/read')
  @Roles('teacher')
  read(@Req() request: AuthenticatedRequest) {
    return this.results.markWarningsRead(request.user!);
  }

  @Post(':id/flag')
  @FilialOwned('teacher_results')
  @Roles('superadmin', 'manager', 'head_manager', 'head_teacher')
  flag(@Param('id', new ParseIntPipe()) id: number, @Body() dto: FlagResultDto, @Req() request: AuthenticatedRequest) {
    return this.results.flag(id, dto, request.user!);
  }
}
