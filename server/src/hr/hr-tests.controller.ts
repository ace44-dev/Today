import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseIntPipe, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard, type AuthenticatedRequest } from '../auth/guards/jwt-auth.guard.js';
import { Roles } from '../auth/roles.js';
import { UpsertQuestionDto } from './dto/test.dto.js';
import { HrTestsService } from './hr-tests.service.js';

const num = (value?: string) => { const n = Number(value); return Number.isInteger(n) && n > 0 ? n : undefined; };

/** HR: xodim testlari banki va natijalari. */
@ApiTags('HR testlar')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Roles('superadmin', 'hr')
@Controller('hr/tests')
export class HrTestsController {
  constructor(private readonly tests: HrTestsService) {}

  @Get('questions')
  questions(@Query('departmentId') departmentId?: string, @Query('level') level?: string, @Query('all') all?: string) {
    return this.tests.listQuestions({ departmentId: num(departmentId), level: level || undefined, includeInactive: all === '1' });
  }

  @Get('summary')
  summary() { return this.tests.summary(); }

  @Post('questions')
  @HttpCode(HttpStatus.CREATED)
  create(@Body() dto: UpsertQuestionDto, @Req() request: AuthenticatedRequest) { return this.tests.createQuestion(dto, request.user!.sub); }

  @Patch('questions/:id')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpsertQuestionDto) { return this.tests.updateQuestion(id, dto); }

  @Delete('questions/:id')
  remove(@Param('id', ParseIntPipe) id: number) { return this.tests.deactivateQuestion(id); }

  @Get('results')
  results(@Query('employeeId') employeeId?: string, @Query('limit') limit?: string) {
    return this.tests.results({ employeeId: num(employeeId), limit: num(limit) });
  }
}
