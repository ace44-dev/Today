import { BadRequestException, Body, Controller, Delete, Get, Param, ParseIntPipe, Post, Put, Req, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '../auth/roles.js';
import { CurrentFilial } from '../filials/current-filial.js';
import type { FilialScope } from '../filials/filial-scope.js';
import { JwtAuthGuard, type AuthenticatedRequest } from '../auth/guards/jwt-auth.guard.js';
import { RateLimit, RateLimitGuard } from '../common/rate-limit.guard.js';
import { CoursePlansService, PLAN_FILE_MAX_BYTES } from './course-plans.service.js';

const actorOf = (request: AuthenticatedRequest) => ({ sub: request.user!.sub, role: request.user!.role });

@ApiTags('Course plans')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('course-plans')
export class CoursePlansController {
  constructor(private readonly service: CoursePlansService) {}

  @Get()
  @Roles('superadmin', 'manager', 'head_manager', 'teacher', 'author', 'head_teacher', 'examiner')
  @ApiOperation({ summary: 'Fanlar böyiça kurs rejalari holati' })
  list(@Req() request: AuthenticatedRequest) {
    return this.service.list(actorOf(request));
  }

  @Post('import')
  @Roles('superadmin', 'teacher', 'author', 'head_teacher', 'examiner')
  @UseGuards(RateLimitGuard)
  @RateLimit(8, 600)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: PLAN_FILE_MAX_BYTES, files: 1 } }))
  @ApiOperation({ summary: 'Excel yoki PDF dan reja mavzularini qoralama sifatida yuklaş' })
  importFile(
    @UploadedFile() file: { buffer: Buffer; originalname: string } | undefined,
    @Body() body: { subject?: string },
    @Req() request: AuthenticatedRequest,
  ) {
    if (!file?.buffer?.length) throw new BadRequestException('Fayl yuborilmadi.');
    return this.service.importFile(file, body?.subject, actorOf(request));
  }

  @Get('group/:groupId')
  @Roles('superadmin', 'manager', 'head_manager', 'teacher', 'head_teacher')
  @ApiOperation({ summary: 'Guruh fani rejasi va ötilgan mavzular jarayoni' })
  groupPlan(@Param('groupId', ParseIntPipe) groupId: number, @Req() request: AuthenticatedRequest, @CurrentFilial() scope: FilialScope) {
    return this.service.groupPlan(groupId, actorOf(request), scope);
  }

  @Put('lessons/:lessonId/unit')
  @Roles('superadmin', 'teacher', 'head_teacher')
  @ApiOperation({ summary: 'Darsni reja mavzusiga boğlaş' })
  setLessonUnit(@Param('lessonId', ParseIntPipe) lessonId: number, @Body() body: { unitId?: number | null }, @Req() request: AuthenticatedRequest, @CurrentFilial() scope: FilialScope) {
    const unitId = body?.unitId == null ? null : Number(body.unitId);
    if (unitId !== null && !Number.isInteger(unitId)) throw new BadRequestException('Mavzu notöğri.');
    return this.service.setLessonUnit(lessonId, unitId, actorOf(request), scope);
  }

  @Get(':subject')
  @Roles('superadmin', 'manager', 'head_manager', 'teacher', 'author', 'head_teacher', 'examiner')
  get(@Param('subject') subject: string, @Req() request: AuthenticatedRequest) {
    return this.service.get(subject, actorOf(request));
  }

  @Put(':subject/units')
  @Roles('superadmin', 'teacher', 'author', 'head_teacher', 'examiner')
  @ApiOperation({ summary: 'Mavzular röyxatini tahrirlaş (tartib, nom, daraja)' })
  saveUnits(@Param('subject') subject: string, @Body() body: { units?: unknown }, @Req() request: AuthenticatedRequest) {
    return this.service.saveUnits(subject, body?.units, actorOf(request));
  }

  @Post(':subject/confirm')
  @Roles('superadmin', 'teacher', 'author', 'head_teacher', 'examiner')
  confirm(@Param('subject') subject: string, @Req() request: AuthenticatedRequest) {
    return this.service.confirm(subject, actorOf(request));
  }

  @Delete(':subject')
  @Roles('superadmin')
  remove(@Param('subject') subject: string, @Req() request: AuthenticatedRequest) {
    return this.service.remove(subject, actorOf(request));
  }
}
