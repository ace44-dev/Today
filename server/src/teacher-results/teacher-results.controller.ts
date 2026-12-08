import { Body, Controller, Get, Param, ParseIntPipe, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard, type AuthenticatedRequest } from '../auth/guards/jwt-auth.guard.js';
import { Roles } from '../auth/roles.js';
import { CreateTeacherResultDto, FlagResultDto } from './teacher-results.dto.js';
import { TeacherResultsService } from './teacher-results.service.js';

@ApiTags('Teacher results')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('teacher-results')
export class TeacherResultsController {
  constructor(private readonly results: TeacherResultsService) {}

  @Get()
  @Roles('superadmin', 'manager', 'teacher')
  list(@Req() request: AuthenticatedRequest) {
    return this.results.list(request.user!);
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
  @Roles('superadmin', 'manager')
  flag(@Param('id', new ParseIntPipe()) id: number, @Body() dto: FlagResultDto, @Req() request: AuthenticatedRequest) {
    return this.results.flag(id, dto, request.user!);
  }
}
