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
  CreateGroupDto,
  RemoveGroupMemberDto,
  UpdateGroupDto,
} from './dto/group.dto.js';
import { GroupsService } from './groups.service.js';
import { CurrentFilial } from '../filials/current-filial.js';
import { FilialOwned, FilialOwnedGuard } from '../filials/filial-owned.guard.js';
import type { FilialScope } from '../filials/filial-scope.js';

@ApiTags('Groups')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, FilialOwnedGuard)
@FilialOwned('groups')
@Controller('groups')
export class GroupsController {
  constructor(private readonly groupsService: GroupsService) {}

  @Get()
  @Roles('superadmin', 'manager', 'examiner', 'accountant')
  list(
    @Query('q') q?: string,
    @Query('subject') subject?: string,
    @Query('level') level?: string,
    @Query('active') active?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
    @CurrentFilial() scope?: FilialScope,
  ) {
    const parsedLevel = Math.floor(Number(level));
    return this.groupsService.list({
      q,
      subject,
      level: parsedLevel >= 1 && parsedLevel <= 4 ? parsedLevel : undefined,
      active: active === 'true' ? true : active === 'false' ? false : undefined,
      paging: parsePage(page, pageSize),
    }, scope!);
  }

  @Get('teachers')
  @Roles('superadmin', 'manager')
  teachers(@CurrentFilial() scope: FilialScope) {
    return this.groupsService.teachers(scope);
  }

  @Get('departures')
  @Roles('superadmin', 'manager')
  departures(@CurrentFilial() scope: FilialScope, @Query('days') days?: string) {
    const value = Math.floor(Number(days));
    return this.groupsService.departures(Number.isFinite(value) ? Math.min(Math.max(value, 7), 365) : 90, scope);
  }

  @Get(':id')
  @Roles('superadmin', 'manager', 'examiner')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.groupsService.findOne(id);
  }

  @Post()
  @Roles('superadmin', 'manager')
  create(@Body() dto: CreateGroupDto, @CurrentFilial() scope: FilialScope) {
    return this.groupsService.create(dto, scope);
  }

  @Patch(':id')
  @Roles('superadmin', 'manager')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateGroupDto) {
    return this.groupsService.update(id, dto);
  }

  @Post(':id/members')
  @Roles('superadmin', 'manager')
  addMember(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: AddGroupMemberDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.groupsService.addMember(id, dto.studentId, request.user?.role);
  }

  @Delete(':id/members/:studentId')
  @Roles('superadmin', 'manager')
  removeMember(
    @Param('id', ParseIntPipe) id: number,
    @Param('studentId', ParseUUIDPipe) studentId: string,
    @Body() dto: RemoveGroupMemberDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.groupsService.removeMember(id, studentId, dto, request.user?.sub);
  }
}
