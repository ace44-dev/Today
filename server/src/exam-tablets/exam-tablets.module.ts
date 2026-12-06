import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { ExamTabletsController } from './exam-tablets.controller.js';
import { ExamTabletsService } from './exam-tablets.service.js';

@Module({
  imports: [AuthModule],
  controllers: [ExamTabletsController],
  providers: [ExamTabletsService],
})
export class ExamTabletsModule {}
