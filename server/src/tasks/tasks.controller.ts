import { CurrentFilial } from '../filials/current-filial.js';
import { FilialOwned, FilialOwnedGuard } from '../filials/filial-owned.guard.js';
import type { FilialScope } from '../filials/filial-scope.js';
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
import { TaskTemplateDto, TaskTemplatesService } from './task-templates.service.js';

const ASSIGNERS = ['superadmin', 'manager', 'head_manager', 'head_teacher', 'chief_accountant'] as const;

const STAFF = STAFF_ROLES.filter((role) => role !== 'tablet');

@ApiTags('Tasks')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, FilialOwnedGuard)
@Controller()
export class TasksController {
  constructor(private readonly tasksService: TasksService, private readonly templates: TaskTemplatesService) {}

  /** Tayyor vazifalar (shablonlar): vazifa beruvchilar hammasini ko'radi va ishlatadi. */
  @Get('task-templates')
  @Roles(...ASSIGNERS)
  listTemplates() {
    return this.templates.list();
  }

  @Post('task-templates')
  @Roles(...ASSIGNERS)
  createTemplate(@Body() dto: TaskTemplateDto, @Req() request: AuthenticatedRequest) {
    return this.templates.create(dto, request.user!);
  }

  @Patch('task-templates/:id')
  @Roles(...ASSIGNERS)
  updateTemplate(@Param('id', ParseIntPipe) id: number, @Body() dto: TaskTemplateDto, @Req() request: AuthenticatedRequest) {
    return this.templates.update(id, dto, request.user!);
  }

  @Delete('task-templates/:id')
  @Roles(...ASSIGNERS)
  removeTemplate(@Param('id', ParseIntPipe) id: number, @Req() request: AuthenticatedRequest) {
    return this.templates.remove(id, request.user!);
  }

  @Get('tasks')
  @Roles(...STAFF)
  list(@Req() request: AuthenticatedRequest, @CurrentFilial() scope: FilialScope, @Query('assigneeId') assigneeId?: string, @Query('status') status?: string) {
    return this.tasksService.list(request.user!, scope, { assigneeId: Number(assigneeId) || undefined, status });
  }

  @Get('tasks/stats')
  @Roles('superadmin')
  stats(@CurrentFilial() scope: FilialScope) {
    return this.tasksService.stats(scope);
  }

  @Get('tasks/assignees')
  @Roles('superadmin', 'manager', 'head_manager', 'head_teacher', 'chief_accountant')
  assignees(@Req() request: AuthenticatedRequest, @CurrentFilial() scope: FilialScope) {
    return this.tasksService.assignees(request.user!.role, scope);
  }

  @Get('tasks/:id')
  @FilialOwned('tasks')
  @Roles(...STAFF)
  get(@Param('id', ParseIntPipe) id: number, @Req() request: AuthenticatedRequest) {
    return this.tasksService.get(id, request.user!);
  }

  @Post('tasks')
  @Roles('superadmin', 'manager', 'head_manager', 'head_teacher', 'chief_accountant')
  create(@Body() dto: CreateTaskDto, @Req() request: AuthenticatedRequest, @CurrentFilial() scope: FilialScope) {
    return this.tasksService.create(dto, request.user!, scope);
  }

  @Patch('tasks/:id')
  @FilialOwned('tasks')
  @Roles('superadmin', 'manager', 'head_manager', 'head_teacher', 'chief_accountant')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateTaskDto, @Req() request: AuthenticatedRequest, @CurrentFilial() scope: FilialScope) {
    return this.tasksService.update(id, dto, request.user!, scope);
  }

  @Patch('tasks/:id/steps/:stepId/complete')
  @FilialOwned('tasks')
  @Roles(...STAFF)
  completeStep(
    @Param('id', ParseIntPipe) id: number,
    @Param('stepId', ParseIntPipe) stepId: number,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.tasksService.completeStep(id, stepId, request.user!);
  }

  @Delete('tasks/:id')
  @FilialOwned('tasks')
  @Roles('superadmin', 'manager', 'head_manager', 'head_teacher', 'chief_accountant')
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
