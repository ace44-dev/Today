import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { HrNotifyService } from '../hr/hr-notify.service.js';
import { StudentAuthGuard } from '../student/student-auth.guard.js';
import { AnnouncementsController, StudentAnnouncementsController } from './announcements.controller.js';
import { AnnouncementsService } from './announcements.service.js';

@Module({
  imports: [AuthModule],
  controllers: [AnnouncementsController, StudentAnnouncementsController],
  providers: [AnnouncementsService, HrNotifyService, StudentAuthGuard],
})
export class AnnouncementsModule {}
