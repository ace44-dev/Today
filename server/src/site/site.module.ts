import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { UploadsModule } from '../uploads/uploads.module.js';
import { SiteController } from './site.controller.js';
import { SiteService } from './site.service.js';

@Module({
  imports: [AuthModule, UploadsModule],
  controllers: [SiteController],
  providers: [SiteService],
})
export class SiteModule {}
