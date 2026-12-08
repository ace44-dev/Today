import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { UploadsModule } from '../uploads/uploads.module.js';
import { LegalController } from './legal.controller.js';
import { LegalService } from './legal.service.js';

@Module({
  imports: [AuthModule, UploadsModule],
  controllers: [LegalController],
  providers: [LegalService],
})
export class LegalModule {}
