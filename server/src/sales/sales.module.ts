import { FinanceModule } from '../finance/finance.module.js';
import { PartnerAppController } from './partner-app.controller.js';
import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { SalesController, SalesLinkController, SalesPublicController } from './sales.controller.js';
import { SalesService } from './sales.service.js';
import { PartnersController, SalesPartnersController } from './partners.controller.js';
import { PartnersService } from './partners.service.js';
import { TelegramPartnerBotService } from './telegram-partner-bot.service.js';

@Module({
  imports: [AuthModule, FinanceModule],
  controllers: [SalesPublicController, SalesLinkController, SalesPartnersController, SalesController, PartnersController, PartnerAppController],
  providers: [SalesService, PartnersService, TelegramPartnerBotService],
})
export class SalesModule {}
