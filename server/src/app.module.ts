import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';

import { AuthModule } from './auth/auth.module.js';
import { ApplicationsModule } from './applications/applications.module.js';
import { CourseCatalogModule } from './course-catalog/course-catalog.module.js';
import { StudentTransfersModule } from './student-transfers/student-transfers.module.js';
import { CoursesModule } from './courses/courses.module.js';
import { SchedulesModule } from './schedules/schedules.module.js';
import { StudentsModule } from './students/students.module.js';
import { GroupsModule } from './groups/groups.module.js';
import { UsersModule } from './users/users.module.js';
import { BooksModule } from './books/books.module.js';
import { ExamModule } from './exam/exam.module.js';
import { ExamEventsModule } from './exam-events/exam-events.module.js';
import { ExamPapersModule } from './exam-papers/exam-papers.module.js';
import { CoursePlansModule } from './course-plans/course-plans.module.js';
import { FilialsModule } from './filials/filials.module.js';
import { RoomsModule } from './rooms/rooms.module.js';
import { FinanceModule } from './finance/finance.module.js';
import { ReportsModule } from './reports/reports.module.js';
import { SettingsModule } from './settings/settings.module.js';
import { PublisherModule } from './publisher/publisher.module.js';
import { SchoolModule } from './school/school.module.js';
import { StudentModule } from './student/student.module.js';
import { QualityModule } from './quality/quality.module.js';
import { AttendanceModule } from './attendance/attendance.module.js';
import { TasksModule } from './tasks/tasks.module.js';
import { ExamTabletsModule } from './exam-tablets/exam-tablets.module.js';
import { NotificationsModule } from './notifications/notifications.module.js';
import { AiModule } from './ai/ai.module.js';
import { TelegramModule } from './telegram/telegram.module.js';
import { UploadsModule } from './uploads/uploads.module.js';
import { SiteModule } from './site/site.module.js';
import { LegalModule } from './legal/legal.module.js';
import { EventsModule } from './events/events.module.js';
import { TeacherResultsModule } from './teacher-results/teacher-results.module.js';
import { BookflowModule } from './bookflow/bookflow.module.js';
import { MessagesModule } from './messages/messages.module.js';
import { TicketsModule } from './tickets/tickets.module.js';
import { AnnouncementsModule } from './announcements/announcements.module.js';
import { SalesModule } from './sales/sales.module.js';
import { ProjectsModule } from './projects/projects.module.js';
import { PushModule } from './push/push.module.js';
import { TopicTestsModule } from './topic-tests/topic-tests.module.js';
import { ShopModule } from './shop/shop.module.js';
import { PsychModule } from './psych/psych.module.js';
import { KpiModule } from './kpi/kpi.module.js';
import { HrModule } from './hr/hr.module.js';
import { MakeupsModule } from './makeups/makeups.module.js';
import { HealthController } from './health.controller.js';

@Module({
  controllers: [HealthController],
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),

    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],

      useFactory: (config: ConfigService) => ({
        type: 'postgres' as const,

        host: config.get<string>('DB_HOST', 'localhost'),
        port: Number(config.get('DB_PORT', 5432)),

        username: config.get<string>('DB_USERNAME'),
        password: config.get<string>('DB_PASSWORD'),
        database: config.get<string>('DB_DATABASE'),

        autoLoadEntities: true,
        synchronize: false,

        ssl:
          config.get<string>('DB_SSL') === 'true'
            ? { rejectUnauthorized: true }
            : false,
      }),
    }),

    AuthModule,
    ApplicationsModule,
    CoursesModule,
    CourseCatalogModule,
    StudentTransfersModule,
    SchedulesModule,
    StudentsModule,
    GroupsModule,
    UsersModule,
    BooksModule,
    ExamModule,
    ExamPapersModule,
    CoursePlansModule,
    ExamEventsModule,
    FilialsModule,
    RoomsModule,
    FinanceModule,
    ReportsModule,
    SettingsModule,
    PublisherModule,
    SchoolModule,
    StudentModule,
    QualityModule,
    NotificationsModule,
    AiModule,
    TelegramModule,
    PushModule,
    TopicTestsModule,
    ShopModule,
    UploadsModule,
    SiteModule,
    LegalModule,
    EventsModule,
    TeacherResultsModule,
    BookflowModule,
    MessagesModule,
    TicketsModule,
    AnnouncementsModule,
    SalesModule,
    ProjectsModule,
    PsychModule,
    KpiModule,
    HrModule,
    MakeupsModule,
    TasksModule,
    ExamTabletsModule,
    AttendanceModule,
  ],
})
export class AppModule {}
