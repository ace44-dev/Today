import { QuestionFilesController } from './question-files.controller.js';
import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { HrAttendanceController } from './hr-attendance.controller.js';
import { HrAttendanceService } from './hr-attendance.service.js';
import { HrController } from './hr.controller.js';
import { HrMeController } from './hr-me.controller.js';
import { HrMeGuard } from './hr-session.js';
import { HrImportService } from './hr-import.service.js';
import { HrApplicationsController, HrPublicVacancyController } from './hr-applications.controller.js';
import { HrGuideExamsController } from './hr-guide-exams.controller.js';
import { HrGuideExamsService } from './hr-guide-exams.service.js';
import { HrApplicationsService } from './hr-applications.service.js';
import { HrTestPapersService } from './hr-test-papers.service.js';
import { HrTestImportService } from './hr-test-import.service.js';
import { HrPracticeService } from './hr-practice.service.js';
import { HrTestsController } from './hr-tests.controller.js';
import { HrTestsService } from './hr-tests.service.js';
import { ExamAiGraderService } from '../exam-events/exam-ai-grader.service.js';
import { HrExamsService } from './hr-exams.service.js';
import { ExamPapersModule } from '../exam-papers/exam-papers.module.js';
import { HrPayrollController } from './hr-payroll.controller.js';
import { HrPayrollService } from './hr-payroll.service.js';
import { HrProbationController } from './hr-probation.controller.js';
import { HrProbationService } from './hr-probation.service.js';
import { HrNotifyService } from './hr-notify.service.js';
import { HrDashboardController } from './hr-dashboard.controller.js';
import { HrBirthdayController } from './hr-birthday.controller.js';
import { HrBirthdayService } from './hr-birthday.service.js';
import { HrDashboardService } from './hr-dashboard.service.js';
import { HrFaceService } from './hr-face.service.js';
import { FaceEngineService } from './face/face-engine.service.js';
import { HrSyncService } from './hr-sync.service.js';
import { HrService } from './hr.service.js';
import { HrGuidesController } from './hr-guides.controller.js';
import { HrGuidesService } from './hr-guides.service.js';
import { UploadsModule } from '../uploads/uploads.module.js';

@Module({
  imports: [AuthModule, ExamPapersModule, UploadsModule],
  controllers: [HrBirthdayController, QuestionFilesController, HrGuidesController, HrGuideExamsController, HrController, HrAttendanceController, HrMeController, HrProbationController, HrTestsController, HrApplicationsController, HrPublicVacancyController, HrPayrollController, HrDashboardController],
  providers: [HrBirthdayService, HrGuideExamsService, HrGuidesService, ExamAiGraderService, HrExamsService, HrService, HrSyncService, HrFaceService, FaceEngineService, HrImportService, HrAttendanceService, HrProbationService, HrTestsService, HrTestPapersService, HrTestImportService, HrPracticeService, HrApplicationsService, HrPayrollService, HrDashboardService, HrNotifyService, HrMeGuard],
  exports: [HrAttendanceService, HrSyncService],
})
export class HrModule {}
