import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { FinanceModule } from '../finance/finance.module.js';
import { KpiController } from './kpi.controller.js';
import { KpiService } from './kpi.service.js';
import { KpiReviewController } from './kpi-review.controller.js';
import { KpiReviewService } from './kpi-review.service.js';
import { RetentionController } from './retention.controller.js';
import { RetentionService } from './retention.service.js';
import { KpiStaffService } from './kpi-staff.service.js';

@Module({
  imports: [AuthModule, FinanceModule],
  controllers: [KpiController, RetentionController, KpiReviewController],
  providers: [KpiService, RetentionService, KpiReviewService, KpiStaffService],
  exports: [RetentionService],
})
export class KpiModule {}
