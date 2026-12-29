import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { MakeupsController, StudentMakeupsController } from './makeups.controller.js';
import { StudentAuthGuard } from '../student/student-auth.guard.js';
import { MakeupsService } from './makeups.service.js';

@Module({
  imports: [AuthModule],
  controllers: [MakeupsController, StudentMakeupsController],
  providers: [MakeupsService, StudentAuthGuard],
})
export class MakeupsModule {}
