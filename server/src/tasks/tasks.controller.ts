import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard, type AuthenticatedRequest } from '../auth/guards/jwt-auth.guard.js';
import { Roles, STAFF_ROLES } from '../auth/roles.js';
import { CreateTaskDto, TasksService, UpdateTaskDto } from './tasks.service.js';

const STAFF = STAFF_ROLES.filter((role) => role !== 'tablet');

@ApiTags('Tasks')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller()
export class TasksController {
  constructor(private readonly tasksService: TasksService) {}

  @Get('tasks')
  @Roles(...STAFF)
  list(@Req() request: AuthenticatedRequest, @Query('assigneeId') assigneeId?: string, @Query('status') status?: string) {
    return this.tasksService.list(request.user!, { assigneeId: Number(assigneeId) || undefined, status });
  }

  @Get('tasks/stats')
  @Roles('superadmin')
  stats() {
    return this.tasksService.stats();
  }

  @Get('tasks/assignees')
  @Roles('superadmin', 'manager')
  assignees(@Req() request: AuthenticatedRequest) {
    return this.tasksService.assignees(request.user!.role);
  }

  @Get('tasks/:id')
  @Roles(...STAFF)
  get(@Param('id', ParseIntPipe) id: number, @Req() request: AuthenticatedRequest) {
    return this.tasksService.get(id, request.user!);
  }

  @Post('tasks')
  @Roles('superadmin', 'manager')
  create(@Body() dto: CreateTaskDto, @Req() request: AuthenticatedRequest) {
    return this.tasksService.create(dto, request.user!);
  }

  @Patch('tasks/:id')
  @Roles('superadmin', 'manager')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateTaskDto, @Req() request: AuthenticatedRequest) {
    return this.tasksService.update(id, dto, request.user!);
  }

  @Patch('tasks/:id/steps/:stepId/complete')
  @Roles(...STAFF)
  completeStep(
    @Param('id', ParseIntPipe) id: number,
    @Param('stepId', ParseIntPipe) stepId: number,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.tasksService.completeStep(id, stepId, request.user!);
  }

  @Delete('tasks/:id')
  @Roles('superadmin', 'manager')
  remove(@Param('id', ParseIntPipe) id: number, @Req() request: AuthenticatedRequest) {
    return this.tasksService.remove(id, request.user!);
  }

  @Get('my-notifications')
  @Roles(...STAFF)
  notifications(@Req() request: AuthenticatedRequest, @Query('unread') unread?: string, @Query('limit') limit?: string) {
    return this.tasksService.notifications(request.user!.sub, unread === 'true', Number(limit) || 50);
  }

  @Post('my-notifications/read-all')
  @Roles(...STAFF)
  markAllRead(@Req() request: AuthenticatedRequest) {
    return this.tasksService.markAllRead(request.user!.sub);
  }

  @Patch('my-notifications/:id/read')
  @Roles(...STAFF)
  markRead(@Param('id', ParseIntPipe) id: number, @Req() request: AuthenticatedRequest) {
    return this.tasksService.markRead(request.user!.sub, id);
  }
}
