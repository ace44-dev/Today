import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { CourseCatalogModule } from '../course-catalog/course-catalog.module.js';
import { UploadsModule } from '../uploads/uploads.module.js';
import { CreditsController } from './credits.controller.js';
import { CreditsService } from './credits.service.js';
import { FinanceController } from './finance.controller.js';
import { FinanceControlController } from './finance-control.controller.js';
import { FinanceControlService } from './finance-control.service.js';
import { FinanceReportService } from './finance-report.service.js';
import { FinanceService } from './finance.service.js';
import { TeacherPayrollService } from './teacher-payroll.service.js';
import { ProjectsModule } from '../projects/projects.module.js';

@Module({
  imports: [AuthModule, UploadsModule, CourseCatalogModule, ProjectsModule],
  controllers: [FinanceController, FinanceControlController, CreditsController],
  providers: [FinanceService, FinanceReportService, TeacherPayrollService, FinanceControlService, CreditsService],
  exports: [FinanceService, TeacherPayrollService, FinanceControlService, CreditsService],
})
export class FinanceModule {}
