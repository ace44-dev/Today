import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { ExamPapersController } from './exam-papers.controller.js';
import { ExamPapersService } from './exam-papers.service.js';
import { ExamSubjectsController } from './exam-subjects.controller.js';
import { ExamSubjectsService } from './exam-subjects.service.js';
import { PdfImportService } from './pdf-import.service.js';
import { SpeakingModule } from '../speaking/speaking.module.js';
import { UploadsModule } from '../uploads/uploads.module.js';

@Module({
  imports: [AuthModule, SpeakingModule, UploadsModule],
  controllers: [ExamPapersController, ExamSubjectsController],
  providers: [ExamPapersService, ExamSubjectsService, PdfImportService],
  exports: [ExamPapersService, ExamSubjectsService],
})
export class ExamPapersModule {}
