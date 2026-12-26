import { Module } from '@nestjs/common';
import { AiModule } from '../ai/ai.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { StudentAuthGuard } from '../student/student-auth.guard.js';
import { QualityController, StudentQualityController } from './quality.controller.js';
import { QualityService } from './quality.service.js';
import { SupportSlotsService } from './support-slots.service.js';

@Module({
  imports: [AuthModule, AiModule],
  controllers: [StudentQualityController, QualityController],
  providers: [QualityService, SupportSlotsService, StudentAuthGuard],
  exports: [QualityService],
})
export class QualityModule {}
