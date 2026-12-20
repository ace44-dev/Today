import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { ExamPapersModule } from '../exam-papers/exam-papers.module.js';
import { ExamAiGraderService } from './exam-ai-grader.service.js';
import { ExamEventsController } from './exam-events.controller.js';
import { ExamEventsService } from './exam-events.service.js';
import { SpeakingRecordingsService } from './speaking-recordings.service.js';
import { SpeakingModule } from '../speaking/speaking.module.js';

@Module({
  imports: [AuthModule, ExamPapersModule, SpeakingModule],
  controllers: [ExamEventsController],
  providers: [ExamEventsService, ExamAiGraderService, SpeakingRecordingsService],
})
export class ExamEventsModule {}
