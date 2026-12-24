import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { SalesController, SalesLinkController, SalesPublicController } from './sales.controller.js';
import { SalesService } from './sales.service.js';

@Module({
  imports: [AuthModule],
  controllers: [SalesPublicController, SalesLinkController, SalesController],
  providers: [SalesService],
})
export class SalesModule {}
