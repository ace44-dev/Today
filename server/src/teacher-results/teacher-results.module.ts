import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { TeacherResultsController } from './teacher-results.controller.js';
import { TeacherResultsService } from './teacher-results.service.js';
import { GroupResultsController } from './group-results.controller.js';
import { GroupResultsService } from './group-results.service.js';
import { TeacherRatingController } from './teacher-rating.controller.js';
import { TeacherRatingService } from './teacher-rating.service.js';

@Module({
  imports: [AuthModule],
  controllers: [TeacherResultsController, GroupResultsController, TeacherRatingController],
  providers: [TeacherResultsService, GroupResultsService, TeacherRatingService],
})
export class TeacherResultsModule {}
