import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { TeacherResultsController } from './teacher-results.controller.js';
import { TeacherResultsService } from './teacher-results.service.js';

@Module({
  imports: [AuthModule],
  controllers: [TeacherResultsController],
  providers: [TeacherResultsService],
})
export class TeacherResultsModule {}
