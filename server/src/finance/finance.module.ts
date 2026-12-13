import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { UploadsModule } from '../uploads/uploads.module.js';
import { FinanceController } from './finance.controller.js';
import { FinanceReportService } from './finance-report.service.js';
import { FinanceService } from './finance.service.js';

@Module({
  imports: [AuthModule, UploadsModule],
  controllers: [FinanceController],
  providers: [FinanceService, FinanceReportService],
  exports: [FinanceService],
})
export class FinanceModule {}
