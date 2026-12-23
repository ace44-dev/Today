import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { UploadsModule } from '../uploads/uploads.module.js';
import { StudentController } from './student.controller.js';
import { StudentService } from './student.service.js';
import { StudentAuthGuard } from './student-auth.guard.js';
import { TopicTestsModule } from '../topic-tests/topic-tests.module.js';

@Module({
  imports: [AuthModule, UploadsModule, TopicTestsModule],
  controllers: [StudentController],
  providers: [StudentService, StudentAuthGuard],
  exports: [StudentService],
})
export class StudentModule {}
