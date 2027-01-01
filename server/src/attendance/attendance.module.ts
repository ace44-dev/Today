import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { SettingsModule } from '../settings/settings.module.js';
import { AttendanceController } from './attendance.controller.js';
import { AttendanceService } from './attendance.service.js';
import { AttendanceDeskService } from './attendance-desk.service.js';
import { PhonesController } from './phones.controller.js';
import { PhonesService } from './phones.service.js';

@Module({
  imports: [AuthModule, SettingsModule],
  controllers: [AttendanceController, PhonesController],
  providers: [AttendanceService, AttendanceDeskService, PhonesService],
})
export class AttendanceModule {}
