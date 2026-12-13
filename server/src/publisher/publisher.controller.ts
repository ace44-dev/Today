import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  JwtAuthGuard,
  type AuthenticatedRequest,
} from '../auth/guards/jwt-auth.guard.js';
import { Roles } from '../auth/roles.js';
import {
  PortalBookDto,
  PortalPaymentDto,
  PortalPaymentUpdateDto,
  PortalStatusDto,
} from './publisher.dto.js';
import { PublisherService } from './publisher.service.js';

/** Nashriyot portali (publisher.*) uchun API. Faqat nashriyot xodimi va admin. */
@ApiTags('Publisher')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Roles('superadmin', 'publisher')
@Controller('publisher')
export class PublisherController {
  constructor(private readonly publisherService: PublisherService) {}

  @Get('orders')
  @Roles('superadmin', 'publisher', 'warehouse')
  orders() {
    return this.publisherService.orders();
  }

  @Patch('orders/:id/status')
  setStatus(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: PortalStatusDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.publisherService.setStatus(id, dto.status, request.user!.sub, request.user!.role);
  }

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

  /** Markaz (ombor) ham ko'radi: nashriyotga qarzini va o'z to'lovlarini shu yerdan kuzatadi. */
  @Get('payments')
  @Roles('superadmin', 'publisher', 'warehouse')
  payments() {
    return this.publisherService.payments();
  }

  // To'lovni faqat to'lagan tomon (markaz/ombor) yozadi: nashriyot "oldim" deb kiritmay qo'ysa ham
  // markazning yozuvi qoladi. Nashriyot to'lovlarni ko'radi, lekin o'zgartira olmaydi.
  @Post('payments')
  @Roles('superadmin', 'warehouse')
  addPayment(@Body() dto: PortalPaymentDto, @Req() request: AuthenticatedRequest) {
    return this.publisherService.addPayment(dto, request.user!.sub);
  }

  @Patch('payments/:id')
  @Roles('superadmin', 'warehouse')
  updatePayment(@Param('id', ParseIntPipe) id: number, @Body() dto: PortalPaymentUpdateDto) {
    return this.publisherService.updatePayment(id, dto);
  }

  @Delete('payments/:id')
  @Roles('superadmin', 'warehouse')
  removePayment(@Param('id', ParseIntPipe) id: number) {
    return this.publisherService.removePayment(id);
  }
}
