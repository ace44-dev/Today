import { Global, Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { FilialScopeService } from './filial-scope.service.js';
import { FilialsController } from './filials.controller.js';
import { FilialsService } from './filials.service.js';

/** Global: har modul `FilialScopeService` ni qo'shimcha import qilmay ishlata oladi. */
@Global()
@Module({
  imports: [AuthModule],
  controllers: [FilialsController],
  providers: [FilialsService, FilialScopeService],
  exports: [FilialScopeService],
})
export class FilialsModule {}
