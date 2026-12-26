import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Roles } from '../auth/roles.js';
import { parsePage } from '../common/pagination.js';
import { JwtAuthGuard, type AuthenticatedRequest } from '../auth/guards/jwt-auth.guard.js';
import {
  AddGroupMemberDto,
  CreateDepartureReasonDto,
  CreateGroupDto,
  UpdateDepartureReasonDto,
  RemoveGroupMemberDto,
  UpdateGroupDto,
} from './dto/group.dto.js';
import { GroupsService } from './groups.service.js';
import { CurrentFilial } from '../filials/current-filial.js';
import { FilialOwned, FilialOwnedGuard } from '../filials/filial-owned.guard.js';
import type { FilialScope } from '../filials/filial-scope.js';
import { ownerOfRequest } from './group-owner.js';

@ApiTags('Groups')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, FilialOwnedGuard)
@FilialOwned('groups')
@Controller('groups')
export class GroupsController {
  constructor(private readonly groupsService: GroupsService) {}

  @Get()
  @Roles('superadmin', 'manager', 'head_manager', 'examiner', 'accountant', 'chief_accountant', 'head_teacher')
  list(
    @Query('q') q?: string,
    @Query('subject') subject?: string,
    @Query('level') level?: string,
    @Query('active') active?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
    @CurrentFilial() scope?: FilialScope,
    @Req() request?: AuthenticatedRequest,
  ) {
    const parsedLevel = Math.floor(Number(level));
    return this.groupsService.list({
      q,
      subject,
      level: parsedLevel >= 1 && parsedLevel <= 4 ? parsedLevel : undefined,
      active: active === 'true' ? true : active === 'false' ? false : undefined,
      pending: active === 'pending',
      paging: parsePage(page, pageSize),
    }, scope!, ownerOfRequest(request));
  }

  @Get('waiting')
  @Roles('superadmin', 'manager', 'head_manager', 'sales')
  waiting(@CurrentFilial() scope: FilialScope) {
    return this.groupsService.waiting(scope);
  }

  @Get('teachers')
  @Roles('superadmin', 'manager', 'head_manager', 'head_teacher')
  teachers(@CurrentFilial() scope: FilialScope) {
    return this.groupsService.teachers(scope);
  }

  @Get('owners')
  @Roles('superadmin', 'manager', 'head_manager')
  owners(@CurrentFilial() scope: FilialScope) {
    return this.groupsService.owners(scope);
  }

  @Get('owners/can-assign')
  @Roles('superadmin', 'manager', 'head_manager')
  async canAssign(@CurrentFilial() scope: FilialScope, @Req() request: AuthenticatedRequest) {
    const actor = { role: request.user!.role, userId: request.user!.sub };
    for (const filialId of scope.ids) if (!(await this.groupsService.canAssign(actor, filialId))) return { canAssign: false };
    return { canAssign: scope.ids.length > 0 };
  }

  @Post('owners/distribute')
  @Roles('superadmin', 'manager', 'head_manager')
  distribute(@CurrentFilial() scope: FilialScope, @Req() request: AuthenticatedRequest) {
    return this.groupsService.distribute(scope, { role: request.user!.role, userId: request.user!.sub });
  }

  @Get('departures')
  @Roles('superadmin', 'manager', 'head_manager')
  departures(@CurrentFilial() scope: FilialScope, @Query('days') days?: string) {
    const value = Math.floor(Number(days));
    return this.groupsService.departures(Number.isFinite(value) ? Math.min(Math.max(value, 7), 365) : 90, scope);
  }

  @Get('departure-reasons')
  @Roles('superadmin', 'manager', 'head_manager', 'head_teacher')
  departureReasons() {
    return this.groupsService.departureReasons();
  }

  @Post('departure-reasons')
  @Roles('superadmin', 'manager', 'head_manager')
  createDepartureReason(@Body() dto: CreateDepartureReasonDto, @Req() request: AuthenticatedRequest) {
    return this.groupsService.createDepartureReason(dto.label, request.user!.sub);
  }

  @Patch('departure-reasons/:key')
  @Roles('superadmin')
  updateDepartureReason(@Param('key') key: string, @Body() dto: UpdateDepartureReasonDto) {
    return this.groupsService.updateDepartureReason(key, dto);
  }

  @Get(':id')
  @Roles('superadmin', 'manager', 'head_manager', 'examiner', 'head_teacher')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.groupsService.findOne(id);
  }

  @Post()
  @Roles('superadmin', 'manager', 'head_manager')
  create(@Body() dto: CreateGroupDto, @CurrentFilial() scope: FilialScope, @Req() request: AuthenticatedRequest) {
    return this.groupsService.create(dto, scope, { role: request.user!.role, userId: request.user!.sub });
  }

  @Patch(':id')
  @Roles('superadmin', 'manager', 'head_manager')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateGroupDto, @Req() request: AuthenticatedRequest) {
    return this.groupsService.update(id, dto, { role: request.user!.role, userId: request.user!.sub });
  }

  /** Hali ochilmagan (kutilayotgan) va bo'sh guruhni bekor qilish. */
  @Delete(':id')
  @Roles('superadmin', 'manager', 'head_manager')
  cancelPending(@Param('id', ParseIntPipe) id: number, @CurrentFilial() scope: FilialScope) {
    return this.groupsService.cancelPending(id, scope);
  }

  @Post(':id/members')
  @Roles('superadmin', 'manager', 'head_manager')
  addMember(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: AddGroupMemberDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.groupsService.addMember(id, dto.studentId, request.user?.role);
  }

  @Delete(':id/members/:studentId')
  @Roles('superadmin', 'manager', 'head_manager')
  removeMember(
    @Param('id', ParseIntPipe) id: number,
    @Param('studentId', ParseUUIDPipe) studentId: string,
    @Body() dto: RemoveGroupMemberDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.groupsService.removeMember(id, studentId, dto, request.user?.sub);
  }
}
