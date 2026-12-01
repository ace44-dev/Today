import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module.js';
import { ExamModule } from '../exam/exam.module.js';
import { StudentIntake } from './entities/student-intake.entity.js';
import { ExamTablet } from './entities/exam-tablet.entity.js';
import { StudentsController } from './students.controller.js';
import { StudentsService } from './students.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([StudentIntake, ExamTablet]), AuthModule, ExamModule],
  controllers: [StudentsController],
  providers: [StudentsService],
})
export class StudentsModule {}
