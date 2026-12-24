import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { TeacherResultsController } from './teacher-results.controller.js';
import { TeacherResultsService } from './teacher-results.service.js';
import { GroupResultsController } from './group-results.controller.js';
import { GroupResultsService } from './group-results.service.js';

@Module({
  imports: [AuthModule],
  controllers: [TeacherResultsController, GroupResultsController],
  providers: [TeacherResultsService, GroupResultsService],
})
export class TeacherResultsModule {}
