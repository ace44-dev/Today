import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { MakeupsController } from './makeups.controller.js';
import { MakeupsService } from './makeups.service.js';

@Module({
  imports: [AuthModule],
  controllers: [MakeupsController],
  providers: [MakeupsService],
})
export class MakeupsModule {}
