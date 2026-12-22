import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { FinanceModule } from '../finance/finance.module.js';
import { KpiController } from './kpi.controller.js';
import { KpiService } from './kpi.service.js';

@Module({
  imports: [AuthModule, FinanceModule],
  controllers: [KpiController],
  providers: [KpiService],
})
export class KpiModule {}
