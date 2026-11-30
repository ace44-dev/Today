import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module.js';
import { StudentIntake } from './entities/student-intake.entity.js';
import { StudentsController } from './students.controller.js';
import { StudentsService } from './students.service.js';
import { QabulAuthGuard } from './qabul-auth.guard.js';
import { QabulAuthService } from './qabul-auth.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([StudentIntake]), AuthModule],
  controllers: [StudentsController],
  providers: [StudentsService, QabulAuthGuard, QabulAuthService],
})
export class StudentsModule {}
