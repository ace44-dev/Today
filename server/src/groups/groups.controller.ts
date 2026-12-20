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

@ApiTags('Groups')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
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
  ) {
    const parsedLevel = Math.floor(Number(level));
    return this.groupsService.list({
      q,
      subject,
      level: parsedLevel >= 1 && parsedLevel <= 4 ? parsedLevel : undefined,
      active: active === 'true' ? true : active === 'false' ? false : undefined,
      paging: parsePage(page, pageSize),
    });
  }

  @Get('teachers')
  @Roles('superadmin', 'manager')
  teachers() {
    return this.groupsService.teachers();
  }

  @Get('filials')
  @Roles('superadmin', 'manager')
  filials() {
    return this.groupsService.filials();
  }

  @Get('departures')
  @Roles('superadmin', 'manager')
  departures(@Query('days') days?: string) {
    const value = Math.floor(Number(days));
    return this.groupsService.departures(Number.isFinite(value) ? Math.min(Math.max(value, 7), 365) : 90);
  }

  @Get(':id')
  @Roles('superadmin', 'manager', 'examiner')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.groupsService.findOne(id);
  }

  @Post()
  @Roles('superadmin', 'manager')
  create(@Body() dto: CreateGroupDto) {
    return this.groupsService.create(dto);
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
