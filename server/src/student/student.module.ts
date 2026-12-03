import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { StudentController } from './student.controller.js';
import { StudentService } from './student.service.js';
import { StudentAuthGuard } from './student-auth.guard.js';

@Module({
  imports: [AuthModule],
  controllers: [StudentController],
  providers: [StudentService, StudentAuthGuard],
  exports: [StudentService],
})
export class StudentModule {}
