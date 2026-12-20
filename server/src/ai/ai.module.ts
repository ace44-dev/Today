import { Global, Module } from '@nestjs/common';

import { AiChatService } from './ai-chat.service.js';

/** Barcha AI chaqiruvlari uchun bitta xizmat (zaxira provayderlar bilan). Global: modullar qayta import qilmaydi. */
@Global()
@Module({
  providers: [AiChatService],
  exports: [AiChatService],
})
export class AiModule {}
