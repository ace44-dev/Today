import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseIntPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { Roles } from '../auth/roles.js';
import { AssignTabletDto, ExamTabletsService, PingTabletDto, TabletPhaseDto } from './exam-tablets.service.js';

@ApiTags('Exam tablets')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('exam-tablets')
export class ExamTabletsController {
  constructor(private readonly service: ExamTabletsService) {}

  @Get()
  @Roles('superadmin', 'manager', 'examiner', 'tablet')
  list(@Query('deviceId') deviceId?: string) {
    return this.service.list(deviceId);
  }

  @Post('assign')
  @HttpCode(HttpStatus.OK)
  @Roles('superadmin', 'manager', 'examiner')
  assign(@Body() dto: AssignTabletDto) {
    return this.service.assign(dto);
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
  @Roles('superadmin', 'manager', 'examiner', 'tablet')
  release(@Param('id', ParseIntPipe) id: number) {
    return this.service.release(id);
  }
}
