import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { ExamPapersController } from './exam-papers.controller.js';
import { ExamPapersService } from './exam-papers.service.js';
import { PdfImportService } from './pdf-import.service.js';

@Module({
  imports: [AuthModule],
  controllers: [ExamPapersController],
  providers: [ExamPapersService, PdfImportService],
  exports: [ExamPapersService],
})
export class ExamPapersModule {}
