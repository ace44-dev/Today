import {
  BadRequestException, Body, Controller, Get, HttpCode, HttpStatus, Param, ParseIntPipe, Patch, Post, Query, Req, UploadedFile, UseGuards, UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard, type AuthenticatedRequest } from '../auth/guards/jwt-auth.guard.js';
import { Roles } from '../auth/roles.js';
import { RateLimit, RateLimitGuard } from '../common/rate-limit.guard.js';
import { CurrentFilial } from '../filials/current-filial.js';
import type { FilialScope } from '../filials/filial-scope.js';
import { IMPORT_MAX_BYTES } from '../students/import/student-import.service.js';
import {
  CreateDepartmentDto, CreateEmployeeDto, CreatePositionDto, ImportEmployeesCommitDto, UpdateEmployeeDto,
} from './dto/employee.dto.js';
import { HrImportService } from './hr-import.service.js';
import { HrService } from './hr.service.js';
import { HrSyncService } from './hr-sync.service.js';

/** Oylik (iş haqi turi va summasi) faqat superadmin tomonidan o'zgartiriladi; HR faqat ko'radi. */
const canSetPay = (request: AuthenticatedRequest) => request.user?.role === 'superadmin';

/** HR: xodimlar kartasi. Shaxsiy ma'lumotlar (pasport, PINFL) bo'lgani uchun faqat HR va superadmin. */
@ApiTags('HR')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Roles('superadmin', 'hr')
@Controller('hr')
export class HrController {
  constructor(private readonly hr: HrService, private readonly importer: HrImportService, private readonly sync: HrSyncService) {}

  /** Tizim hisoblari (o'qituvchi, menejer...) uchun karta yo'q bo'lsa, ro'yxat ochilganda o'zi yaratiladi. */
  private async ensureSynced() {
    if ((await this.sync.pendingCount()) > 0) await this.sync.syncUsers();
  }

  @Post('employees/sync-users')
  syncUsers() { return this.sync.syncUsers(); }

  @Get('employees')
  async list(
    @CurrentFilial() scope: FilialScope,
    @Query('q') q?: string,
    @Query('status') status?: string,
    @Query('departmentId') departmentId?: string,
  ) {
    await this.ensureSynced();
    const department = Number(departmentId);
    return this.hr.list({ q, status, departmentId: Number.isInteger(department) && department > 0 ? department : undefined }, scope);
  }

  @Get('employees/:id')
  get(@Param('id', ParseIntPipe) id: number, @CurrentFilial() scope: FilialScope) {
    return this.hr.get(id, scope);
  }

  @Post('employees')
  create(@Body() dto: CreateEmployeeDto, @CurrentFilial() scope: FilialScope, @Req() request: AuthenticatedRequest) {
    return this.hr.create(dto, scope, canSetPay(request));
  }

  @Patch('employees/:id')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateEmployeeDto, @CurrentFilial() scope: FilialScope, @Req() request: AuthenticatedRequest) {
    return this.hr.update(id, dto, scope, canSetPay(request));
  }

  @Get('structure')
  async structure() {
    await this.ensureSynced();
    return this.hr.structure();
  }

  @Post('departments')
  createDepartment(@Body() dto: CreateDepartmentDto) {
    return this.hr.createDepartment(dto.name);
  }

  @Post('positions')
  createPosition(@Body() dto: CreatePositionDto) {
    return this.hr.createPosition(dto.departmentId, dto.name);
  }

  @Get('linkable-users')
  linkableUsers(@CurrentFilial() scope: FilialScope) {
    return this.hr.linkableUsers(scope);
  }

  @Post('import/preview')
  @UseGuards(RateLimitGuard)
  @RateLimit(8, 60)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: IMPORT_MAX_BYTES, files: 1 } }))
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Excel/CSV dan xodimlar: ustunlar AI bilan moslanadi, saqlamasdan köriş' })
  importPreview(
    @UploadedFile() file: { buffer: Buffer; originalname: string } | undefined,
    @Body('mapping') mapping: string | undefined,
    @CurrentFilial() scope: FilialScope,
  ) {
    if (!file?.buffer?.length) throw new BadRequestException('Fayl yuborilmadi.');
    return this.importer.preview(file.buffer, file.originalname || 'xodimlar.xlsx', scope, mapping);
  }

  @Post('import/commit')
  @UseGuards(RateLimitGuard)
  @RateLimit(8, 60)
  @HttpCode(HttpStatus.OK)
  importCommit(@Body() dto: ImportEmployeesCommitDto, @CurrentFilial() scope: FilialScope, @Req() request: AuthenticatedRequest) {
    return this.importer.commit(dto.rows, scope, canSetPay(request));
  }
}
