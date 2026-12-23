import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { FinanceModule } from '../finance/finance.module.js';
import { KpiController } from './kpi.controller.js';
import { KpiService } from './kpi.service.js';
import { RetentionController } from './retention.controller.js';
import { RetentionService } from './retention.service.js';

@Module({
  imports: [AuthModule, FinanceModule],
  controllers: [KpiController, RetentionController],
  providers: [KpiService, RetentionService],
  exports: [RetentionService],
})
export class KpiModule {}
