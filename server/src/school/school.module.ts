import { TeacherLessonsController } from './teacher-lessons.controller.js';
import { TeacherLessonsService } from './teacher-lessons.service.js';
import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { StudentModule } from '../student/student.module.js';
import { UploadsModule } from '../uploads/uploads.module.js';
import { HomeworkAiService } from './homework-ai.service.js';
import { SchoolController } from './school.controller.js';
import { SchoolService } from './school.service.js';
import { TeacherAuthGuard } from './teacher-auth.guard.js';

@Module({
  imports: [AuthModule, StudentModule, UploadsModule],
  controllers: [SchoolController, TeacherLessonsController],
  providers: [SchoolService, TeacherAuthGuard, HomeworkAiService, TeacherLessonsService],
  exports: [TeacherLessonsService],
})
export class SchoolModule {}
