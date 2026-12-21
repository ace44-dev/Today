import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { HrAttendanceController } from './hr-attendance.controller.js';
import { HrAttendanceService } from './hr-attendance.service.js';
import { HrController } from './hr.controller.js';
import { HrImportService } from './hr-import.service.js';
import { HrService } from './hr.service.js';

@Module({
  imports: [AuthModule],
  controllers: [HrController, HrAttendanceController],
  providers: [HrService, HrImportService, HrAttendanceService],
  exports: [HrAttendanceService],
})
export class HrModule {}
