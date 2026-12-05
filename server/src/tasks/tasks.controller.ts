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
import { Roles } from '../auth/roles.js';
import { CreateTaskDto, TasksService, UpdateTaskDto } from './tasks.service.js';

const STAFF = ['admin', 'manager', 'examiner', 'publisher', 'teacher'] as const;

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
  @Roles('admin')
  stats() {
    return this.tasksService.stats();
  }

  @Get('tasks/assignees')
  @Roles('admin')
  assignees() {
    return this.tasksService.assignees();
  }

  @Get('tasks/:id')
  @Roles(...STAFF)
  get(@Param('id', ParseIntPipe) id: number, @Req() request: AuthenticatedRequest) {
    return this.tasksService.get(id, request.user!);
  }

  @Post('tasks')
  @Roles('admin')
  create(@Body() dto: CreateTaskDto, @Req() request: AuthenticatedRequest) {
    return this.tasksService.create(dto, request.user!.sub);
  }

  @Patch('tasks/:id')
  @Roles('admin')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateTaskDto, @Req() request: AuthenticatedRequest) {
    return this.tasksService.update(id, dto, request.user!.sub);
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
  @Roles('admin')
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.tasksService.remove(id);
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
