import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module.js';
import { CourseCatalogModule } from '../course-catalog/course-catalog.module.js';
import { ExamModule } from '../exam/exam.module.js';
import { StudentIntake } from './entities/student-intake.entity.js';
import { StudentImportService } from './import/student-import.service.js';
import { IntakeExtractService } from './intake-extract.service.js';
import { StudentsController } from './students.controller.js';
import { StudentsService } from './students.service.js';
import { StudentHistoryService } from './student-history.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([StudentIntake]), AuthModule, ExamModule, CourseCatalogModule],
  controllers: [StudentsController],
  providers: [StudentsService, IntakeExtractService, StudentImportService, StudentHistoryService],
})
export class StudentsModule {}
