import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { ExamPapersModule } from '../exam-papers/exam-papers.module.js';
import { ExamAiGraderService } from './exam-ai-grader.service.js';
import { ExamEventsController } from './exam-events.controller.js';
import { ExamEventsService } from './exam-events.service.js';

@Module({
  imports: [AuthModule, ExamPapersModule],
  controllers: [ExamEventsController],
  providers: [ExamEventsService, ExamAiGraderService],
})
export class ExamEventsModule {}
