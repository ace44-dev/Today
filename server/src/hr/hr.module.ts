import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { HrAttendanceController } from './hr-attendance.controller.js';
import { HrAttendanceService } from './hr-attendance.service.js';
import { HrController } from './hr.controller.js';
import { HrMeController } from './hr-me.controller.js';
import { HrMeGuard } from './hr-session.js';
import { HrImportService } from './hr-import.service.js';
import { HrProbationController } from './hr-probation.controller.js';
import { HrProbationService } from './hr-probation.service.js';
import { HrService } from './hr.service.js';

@Module({
  imports: [AuthModule],
  controllers: [HrController, HrAttendanceController, HrMeController, HrProbationController],
  providers: [HrService, HrImportService, HrAttendanceService, HrProbationService, HrMeGuard],
  exports: [HrAttendanceService],
})
export class HrModule {}
