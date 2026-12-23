import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { TopicTestsController } from './topic-tests.controller.js';
import { TopicTestsService } from './topic-tests.service.js';

@Module({
  imports: [AuthModule],
  controllers: [TopicTestsController],
  providers: [TopicTestsService],
  exports: [TopicTestsService],
})
export class TopicTestsModule {}
