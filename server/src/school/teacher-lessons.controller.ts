import { Body, Controller, Get, Param, ParseIntPipe, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsInt, IsNumber, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength } from 'class-validator';
import { JwtAuthGuard, type AuthenticatedRequest } from '../auth/guards/jwt-auth.guard.js';
import { Roles } from '../auth/roles.js';
import { CurrentFilial } from '../filials/current-filial.js';
import type { FilialScope } from '../filials/filial-scope.js';
import { TeacherLessonsService } from './teacher-lessons.service.js';

class GeoDto {
  @IsOptional() @IsNumber() @Min(-90) @Max(90) lat?: number;
  @IsOptional() @IsNumber() @Min(-180) @Max(180) lng?: number;
  @IsOptional() @IsNumber() @Min(0) @Max(100_000) accuracy?: number;
}
class StartDto extends GeoDto {
  @IsInt() @Min(1) groupId: number;
  @IsString() @Matches(/^\d{2}:\d{2}(:\d{2})?$/) startTime: string;
}
class ReportDto {
  @IsString() @MinLength(1) @MaxLength(4000) text: string;
  @IsOptional() @IsString() @MaxLength(500) photoUrl?: string;
}

/** O'qituvchi darsi: "Boşladim" / "Tugatdim", hisobot va rahbariyat nazorati. */
@ApiTags('teacher-lessons')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller()
export class TeacherLessonsController {
  constructor(private readonly lessons: TeacherLessonsService) {}

  @Get('teacher/lessons/today')
  @Roles('teacher', 'support_teacher')
  today(@Req() req: AuthenticatedRequest) {
    return this.lessons.today(req.user!.sub);
  }

  @Post('teacher/lessons/start')
  @Roles('teacher', 'support_teacher')
  start(@Req() req: AuthenticatedRequest, @Body() dto: StartDto) {
    return this.lessons.start(req.user!.sub, dto);
  }

  @Post('teacher/lessons/:id/end')
  @Roles('teacher', 'support_teacher')
  end(@Req() req: AuthenticatedRequest, @Param('id', ParseIntPipe) id: number, @Body() dto: GeoDto) {
    return this.lessons.end(req.user!.sub, id, dto);
  }

  @Put('teacher/lessons/:id/report')
  @Roles('teacher', 'support_teacher')
  report(@Req() req: AuthenticatedRequest, @Param('id', ParseIntPipe) id: number, @Body() dto: ReportDto) {
    return this.lessons.report(req.user!.sub, id, dto);
  }

  @Get('lessons/control')
  @Roles('superadmin', 'head_teacher', 'manager', 'head_manager')
  control(@CurrentFilial() scope: FilialScope, @Query('date') date?: string) {
    return this.lessons.control(scope, date);
  }
}
