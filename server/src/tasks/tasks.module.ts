import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { UploadsModule } from '../uploads/uploads.module.js';
import { TasksController } from './tasks.controller.js';
import { TasksService } from './tasks.service.js';
import { TaskTemplatesService } from './task-templates.service.js';

@Module({
  imports: [AuthModule, UploadsModule],
  controllers: [TasksController],
  providers: [TasksService, TaskTemplatesService],
})
export class TasksModule {}
