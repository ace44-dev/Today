import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { SchoolController } from './school.controller.js';
import { SchoolService } from './school.service.js';
import { TeacherAuthGuard } from './teacher-auth.guard.js';

@Module({
  imports: [AuthModule],
  controllers: [SchoolController],
  providers: [SchoolService, TeacherAuthGuard],
})
export class SchoolModule {}
