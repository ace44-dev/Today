import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { TelegramController } from './telegram.controller.js';
import { TelegramBotService } from './telegram-bot.service.js';
import { TelegramTeacherAuthService } from './telegram-teacher-auth.service.js';

@Module({
  imports: [AuthModule],
  controllers: [TelegramController],
  providers: [TelegramTeacherAuthService, TelegramBotService],
})
export class TelegramModule {}
