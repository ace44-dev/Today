import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { ReportsController } from './reports.controller.js';
import { TeacherPayrollService } from '../finance/teacher-payroll.service.js';
import { BookEconomicsService } from './book-economics.service.js';
import { ReportsService } from './reports.service.js';

@Module({
  imports: [AuthModule],
  controllers: [ReportsController],
  providers: [ReportsService, BookEconomicsService, TeacherPayrollService],
})
export class ReportsModule {}
