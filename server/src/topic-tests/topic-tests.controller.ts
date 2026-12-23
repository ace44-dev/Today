import { Body, Controller, Get, Param, ParseIntPipe, Put, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard, type AuthenticatedRequest } from '../auth/guards/jwt-auth.guard.js';
import { Roles } from '../auth/roles.js';
import { TopicTestsService } from './topic-tests.service.js';

/** Examiner: mavzu bo'yicha 3 darajali uy vazifasi testlari va natijalar. */
@ApiTags('Mavzu testlari')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('topic-tests')
export class TopicTestsController {
  constructor(private readonly tests: TopicTestsService) {}

  @Roles('superadmin', 'examiner')
  @Get('units/:unitId')
  forUnit(@Param('unitId', ParseIntPipe) unitId: number) {
    return this.tests.forUnit(unitId);
  }

  @Roles('superadmin', 'examiner')
  @Put('units/:unitId/levels/:level')
  save(
    @Param('unitId', ParseIntPipe) unitId: number,
    @Param('level', ParseIntPipe) level: number,
    @Body() body: { passPercent?: unknown; questions?: unknown; isPublished?: unknown },
    @Req() request: AuthenticatedRequest,
  ) {
    return this.tests.save(unitId, level, body ?? {}, request.user!.sub);
  }

  @Roles('superadmin', 'examiner')
  @Get('units/:unitId/results')
  results(@Param('unitId', ParseIntPipe) unitId: number) {
    return this.tests.results(unitId);
  }
}
