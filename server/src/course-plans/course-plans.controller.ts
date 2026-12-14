import { BadRequestException, Body, Controller, Delete, Get, Param, Post, Put, Req, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '../auth/roles.js';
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
  @Roles('superadmin', 'manager', 'teacher')
  @ApiOperation({ summary: 'Fanlar bo‘yicha kurs rejalari holati' })
  list(@Req() request: AuthenticatedRequest) {
    return this.service.list(actorOf(request));
  }

  @Post('import')
  @Roles('superadmin', 'teacher')
  @UseGuards(RateLimitGuard)
  @RateLimit(8, 600)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: PLAN_FILE_MAX_BYTES, files: 1 } }))
  @ApiOperation({ summary: 'Excel yoki PDF dan reja mavzularini qoralama sifatida yuklash' })
  importFile(
    @UploadedFile() file: { buffer: Buffer; originalname: string } | undefined,
    @Body() body: { subject?: string },
    @Req() request: AuthenticatedRequest,
  ) {
    if (!file?.buffer?.length) throw new BadRequestException('Fayl yuborilmadi.');
    return this.service.importFile(file, body?.subject, actorOf(request));
  }

  @Get(':subject')
  @Roles('superadmin', 'manager', 'teacher')
  get(@Param('subject') subject: string, @Req() request: AuthenticatedRequest) {
    return this.service.get(subject, actorOf(request));
  }

  @Put(':subject/units')
  @Roles('superadmin', 'teacher')
  @ApiOperation({ summary: 'Mavzular ro‘yxatini tahrirlash (tartib, nom, daraja)' })
  saveUnits(@Param('subject') subject: string, @Body() body: { units?: unknown }, @Req() request: AuthenticatedRequest) {
    return this.service.saveUnits(subject, body?.units, actorOf(request));
  }

  @Post(':subject/confirm')
  @Roles('superadmin', 'teacher')
  confirm(@Param('subject') subject: string, @Req() request: AuthenticatedRequest) {
    return this.service.confirm(subject, actorOf(request));
  }

  @Delete(':subject')
  @Roles('superadmin')
  remove(@Param('subject') subject: string, @Req() request: AuthenticatedRequest) {
    return this.service.remove(subject, actorOf(request));
  }
}
