import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseIntPipe, Patch, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard, type AuthenticatedRequest } from '../auth/guards/jwt-auth.guard.js';
import { Roles } from '../auth/roles.js';
import { CreatePaperDto, ReplaceQuestionsDto, UpdatePaperDto } from './dto/test.dto.js';
import { HrTestPapersService } from './hr-test-papers.service.js';
import { HrTestsService } from './hr-tests.service.js';

const num = (value?: string) => { const n = Number(value); return Number.isInteger(n) && n > 0 ? n : undefined; };

/** HR: xodim testlari (varaqlar), savol muharriri, statistika va natijalar. */
@ApiTags('HR testlar')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Roles('superadmin', 'hr')
@Controller('hr/tests')
export class HrTestsController {
  constructor(private readonly tests: HrTestsService, private readonly papers: HrTestPapersService) {}

  @Get('departments')
  departments() { return this.papers.departments(); }

  @Get('papers')
  list(@Query('departmentId') departmentId?: string, @Query('status') status?: string) {
    return this.papers.list({ departmentId: num(departmentId), status: status || undefined });
  }

  @Post('papers')
  @HttpCode(HttpStatus.CREATED)
  create(@Body() dto: CreatePaperDto, @Req() request: AuthenticatedRequest) { return this.papers.create(dto, request.user!.sub); }

  @Get('papers/:id')
  get(@Param('id', ParseIntPipe) id: number) { return this.papers.get(id); }

  @Patch('papers/:id')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdatePaperDto) { return this.papers.update(id, dto); }

  @Put('papers/:id/questions')
  replaceQuestions(@Param('id', ParseIntPipe) id: number, @Body() dto: ReplaceQuestionsDto, @Req() request: AuthenticatedRequest) {
    return this.papers.replaceQuestions(id, dto.questions, request.user!.sub);
  }

  @Post('papers/:id/duplicate')
  @HttpCode(HttpStatus.CREATED)
  duplicate(@Param('id', ParseIntPipe) id: number, @Req() request: AuthenticatedRequest) { return this.papers.duplicate(id, request.user!.sub); }

  @Get('papers/:id/stats')
  stats(@Param('id', ParseIntPipe) id: number) { return this.papers.stats(id); }

  @Delete('papers/:id')
  remove(@Param('id', ParseIntPipe) id: number) { return this.papers.remove(id); }

  @Get('results')
  results(@Query('employeeId') employeeId?: string, @Query('limit') limit?: string) {
    return this.tests.results({ employeeId: num(employeeId), limit: num(limit) });
  }
}
