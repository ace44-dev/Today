import { CurrentFilial } from '../filials/current-filial.js';
import { FilialOwned, FilialOwnedGuard } from '../filials/filial-owned.guard.js';
import type { FilialScope } from '../filials/filial-scope.js';
import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseIntPipe, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard, type AuthenticatedRequest } from '../auth/guards/jwt-auth.guard.js';
import { Roles } from '../auth/roles.js';
import { AssignTabletDto, CreateTabletDto, ExamTabletsService, PingTabletDto, RenameTabletDto, SetTabletCountDto, TabletPhaseDto } from './exam-tablets.service.js';

@ApiTags('Exam tablets')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, FilialOwnedGuard)
@FilialOwned('exam_tablets')
@Controller('exam-tablets')
export class ExamTabletsController {
  constructor(private readonly service: ExamTabletsService) {}

  @Get()
  @Roles('superadmin', 'manager', 'head_manager', 'examiner', 'tablet')
  list(@CurrentFilial() scope: FilialScope, @Query('deviceId') deviceId?: string) {
    return this.service.list(deviceId, scope);
  }

  @Post()
  @Roles('superadmin', 'examiner')
  create(@Body() dto: CreateTabletDto, @CurrentFilial() scope: FilialScope) {
    return this.service.create(dto, scope);
  }

  @Post('count')
  @HttpCode(HttpStatus.OK)
  @Roles('superadmin', 'examiner')
  setCount(@Body() dto: SetTabletCountDto, @CurrentFilial() scope: FilialScope) {
    return this.service.setCount(dto, scope);
  }

  @Post('pair-code')
  @HttpCode(HttpStatus.OK)
  @Roles('superadmin', 'examiner')
  pairCode(@CurrentFilial() scope: FilialScope, @Req() request: AuthenticatedRequest) {
    return this.service.createPairCode(scope, request.user!.sub);
  }

  @Patch(':id')
  @Roles('superadmin', 'examiner')
  rename(@Param('id', ParseIntPipe) id: number, @Body() dto: RenameTabletDto) {
    return this.service.rename(id, dto);
  }

  @Delete(':id')
  @Roles('superadmin', 'examiner')
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.service.remove(id);
  }

  @Post('assign')
  @HttpCode(HttpStatus.OK)
  @Roles('superadmin', 'examiner')
  assign(@Body() dto: AssignTabletDto, @CurrentFilial() scope: FilialScope) {
    return this.service.assign(dto, scope);
  }

  @Post(':id/ping')
  @HttpCode(HttpStatus.OK)
  @Roles('superadmin', 'tablet')
  ping(@Param('id', ParseIntPipe) id: number, @Body() dto: PingTabletDto) {
    return this.service.ping(id, dto);
  }

  @Post(':id/leave')
  @HttpCode(HttpStatus.OK)
  @Roles('superadmin', 'tablet')
  leave(@Param('id', ParseIntPipe) id: number, @Body() dto: PingTabletDto) {
    return this.service.leave(id, dto);
  }

  @Patch(':id/phase')
  @Roles('superadmin', 'tablet')
  phase(@Param('id', ParseIntPipe) id: number, @Body() dto: TabletPhaseDto) {
    return this.service.setPhase(id, dto);
  }

  @Delete(':id/assignment')
  @Roles('superadmin', 'manager', 'head_manager', 'examiner', 'tablet')
  release(@Param('id', ParseIntPipe) id: number) {
    return this.service.release(id);
  }
}
