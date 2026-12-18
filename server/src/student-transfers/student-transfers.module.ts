import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { StudentTransfersController } from './student-transfers.controller.js';
import { StudentTransfersService } from './student-transfers.service.js';

@Module({
  imports: [AuthModule],
  controllers: [StudentTransfersController],
  providers: [StudentTransfersService],
})
export class StudentTransfersModule {}
