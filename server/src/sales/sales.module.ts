import { FinanceModule } from '../finance/finance.module.js';
import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { SalesController, SalesLinkController, SalesPublicController } from './sales.controller.js';
import { SalesService } from './sales.service.js';
import { PartnersController, SalesPartnersController } from './partners.controller.js';
import { PartnersService } from './partners.service.js';

@Module({
  imports: [AuthModule, FinanceModule],
  controllers: [SalesPublicController, SalesLinkController, SalesPartnersController, SalesController, PartnersController],
  providers: [SalesService, PartnersService],
})
export class SalesModule {}
