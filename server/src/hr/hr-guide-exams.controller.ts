import { Body, Controller, Delete, Get, Param, ParseIntPipe, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard, type AuthenticatedRequest } from '../auth/guards/jwt-auth.guard.js';
import { Roles } from '../auth/roles.js';
import { CurrentFilial } from '../filials/current-filial.js';
import type { FilialScope } from '../filials/filial-scope.js';
import { CreateGuideExamDto } from './dto/test.dto.js';
import { HrGuideExamsService } from './hr-guide-exams.service.js';

/** HR: yo'riqnoma bo'yicha imtihon (mavzular, kimga, vaqt va joy) va natijalari. */
@ApiTags('HR yo‘riqnoma imtihoni')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Roles('superadmin', 'hr')
@Controller('hr/guide-exams')
export class HrGuideExamsController {
  constructor(private readonly exams: HrGuideExamsService) {}

  @Get('topics')
  topics() { return this.exams.topics(); }

  @Get()
  list(@CurrentFilial() scope: FilialScope) { return this.exams.list(scope); }

  @Get(':id')
  detail(@Param('id', ParseIntPipe) id: number, @CurrentFilial() scope: FilialScope) { return this.exams.detail(id, scope); }

  @Post()
  create(@Req() request: AuthenticatedRequest, @Body() dto: CreateGuideExamDto, @CurrentFilial() scope: FilialScope) {
    return this.exams.create(request.user!.sub, scope, dto);
  }

  @Delete(':id')
  cancel(@Param('id', ParseIntPipe) id: number, @CurrentFilial() scope: FilialScope) { return this.exams.cancel(id, scope); }
}
