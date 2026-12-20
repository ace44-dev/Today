import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { ExamPapersModule } from '../exam-papers/exam-papers.module.js';
import { ExamController } from './exam.controller.js';
import { ExamService } from './exam.service.js';

@Module({
  imports: [AuthModule, ExamPapersModule],
  controllers: [ExamController],
  providers: [ExamService],
  exports: [ExamService],
})
export class ExamModule {}
