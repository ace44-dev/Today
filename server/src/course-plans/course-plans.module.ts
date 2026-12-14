import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { CoursePlansController } from './course-plans.controller.js';
import { CoursePlansService } from './course-plans.service.js';

@Module({
  imports: [AuthModule],
  controllers: [CoursePlansController],
  providers: [CoursePlansService],
})
export class CoursePlansModule {}
