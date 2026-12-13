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
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Roles } from '../auth/roles.js';
import { parsePage } from '../common/pagination.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import {
  AddGroupMemberDto,
  CreateGroupDto,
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
  ) {
    return this.groupsService.addMember(id, dto.studentId);
  }

  @Delete(':id/members/:studentId')
  @Roles('superadmin', 'manager')
  removeMember(
    @Param('id', ParseIntPipe) id: number,
    @Param('studentId', ParseUUIDPipe) studentId: string,
  ) {
    return this.groupsService.removeMember(id, studentId);
  }
}
