import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { PsychController } from './psych.controller.js';
import { PsychService } from './psych.service.js';

@Module({
  imports: [AuthModule],
  controllers: [PsychController],
  providers: [PsychService],
})
export class PsychModule {}
