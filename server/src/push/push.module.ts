import { Global, Module } from '@nestjs/common';
import { PushService } from './push.service.js';

/** Bot orqali bildirishnoma yuborish (o'quvchi va o'qituvchilarga). Global: istalgan modul ishlata oladi. */
@Global()
@Module({
  providers: [PushService],
  exports: [PushService],
})
export class PushModule {}
