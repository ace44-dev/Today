import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { KpiModule } from '../kpi/kpi.module.js';
import { DailyControlService } from './daily-control.service.js';
import { ReportsController } from './reports.controller.js';
import { TeacherPayrollService } from '../finance/teacher-payroll.service.js';
import { BookEconomicsService } from './book-economics.service.js';
import { ReportsService } from './reports.service.js';

@Module({
  imports: [AuthModule, KpiModule],
  controllers: [ReportsController],
  providers: [ReportsService, DailyControlService, BookEconomicsService, TeacherPayrollService],
})
export class ReportsModule {}
