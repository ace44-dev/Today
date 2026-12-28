import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { Roles } from '../auth/roles.js';
import { PortalBookDto } from './publisher.dto.js';
import { PublisherService } from './publisher.service.js';

/** Nashriyot portali (publisher.*) uchun API. Faqat nashriyot xodimi va admin. */
@ApiTags('Publisher')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Roles('superadmin', 'publisher')
@Controller('publisher')
export class PublisherController {
  constructor(private readonly publisherService: PublisherService) {}

  @Get('books')
  @Roles('superadmin', 'publisher', 'warehouse')
  books() {
    return this.publisherService.books();
  }

  @Post('books')
  createBook(@Body() dto: PortalBookDto) {
    return this.publisherService.createBook(dto);
  }

  @Patch('books/:id')
  updateBook(@Param('id', ParseIntPipe) id: number, @Body() dto: PortalBookDto) {
    return this.publisherService.updateBook(id, dto);
  }
}
