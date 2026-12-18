import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { CourseCatalogController } from './course-catalog.controller.js';
import { CourseCatalogService } from './course-catalog.service.js';

@Module({
  imports: [AuthModule],
  controllers: [CourseCatalogController],
  providers: [CourseCatalogService],
  exports: [CourseCatalogService],
})
export class CourseCatalogModule {}
