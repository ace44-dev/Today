import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { CoursesController } from './courses.controller.js';
import { CoursesService } from './courses.service.js';

import { Course } from './entities/course.entity.js';
import { CourseSchedule } from './entities/course-schedule.entity.js';

import { AuthModule } from '../auth/auth.module.js';
import { UploadsModule } from '../uploads/uploads.module.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([Course, CourseSchedule]),
    AuthModule,
    UploadsModule,
  ],
  controllers: [CoursesController],
  providers: [CoursesService],
  exports: [CoursesService],
})
export class CoursesModule {}