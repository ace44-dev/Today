import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { CourseCatalogModule } from '../course-catalog/course-catalog.module.js';
import { UploadsModule } from '../uploads/uploads.module.js';
import { FinanceController } from './finance.controller.js';
import { FinanceReportService } from './finance-report.service.js';
import { FinanceService } from './finance.service.js';
import { TeacherPayrollService } from './teacher-payroll.service.js';

@Module({
  imports: [AuthModule, UploadsModule, CourseCatalogModule],
  controllers: [FinanceController],
  providers: [FinanceService, FinanceReportService, TeacherPayrollService],
  exports: [FinanceService, TeacherPayrollService],
})
export class FinanceModule {}
