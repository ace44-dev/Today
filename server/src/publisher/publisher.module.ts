import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { BooksModule } from '../books/books.module.js';
import { PublisherController } from './publisher.controller.js';
import { PublisherService } from './publisher.service.js';

@Module({
  imports: [AuthModule, BooksModule],
  controllers: [PublisherController],
  providers: [PublisherService],
})
export class PublisherModule {}
