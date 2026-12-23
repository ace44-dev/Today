import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { HrModule } from '../hr/hr.module.js';
import { TelegramController, TelegramHrController } from './telegram.controller.js';
import { TelegramBotService } from './telegram-bot.service.js';
import { TelegramHrAuthService } from './telegram-hr-auth.service.js';
import { TelegramHrBotService } from './telegram-hr-bot.service.js';
import { TelegramTeacherAuthService } from './telegram-teacher-auth.service.js';

@Module({
  imports: [AuthModule, HrModule],
  controllers: [TelegramController, TelegramHrController],
  providers: [TelegramTeacherAuthService, TelegramBotService, TelegramHrAuthService, TelegramHrBotService],
})
export class TelegramModule {}
