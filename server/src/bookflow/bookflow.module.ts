import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { BookflowController } from './bookflow.controller.js';
import { BookflowService } from './bookflow.service.js';

@Module({
  imports: [AuthModule],
  controllers: [BookflowController],
  providers: [BookflowService],
})
export class BookflowModule {}
