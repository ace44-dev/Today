import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  JwtAuthGuard,
  type AuthenticatedRequest,
} from '../auth/guards/jwt-auth.guard.js';
import { Roles } from '../auth/roles.js';
import { BooksService } from './books.service.js';
import {
  ChangeStatusDto,
  CreateBookDto,
  CreateOrderDto,
  ORDER_STATUSES,
  PaymentDto,
  PricingDto,
  UpdateBookDto,
} from './dto/books.dto.js';

@ApiTags('Books')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller()
export class BooksController {
  constructor(private readonly booksService: BooksService) {}

  // ---- Katalog ----

  @Get('books')
  @Roles('admin', 'manager', 'typography')
  listBooks() {
    return this.booksService.listBooks();
  }

  @Post('books')
  @Roles('admin', 'manager')
  createBook(@Body() dto: CreateBookDto) {
    return this.booksService.createBook(dto);
  }

  @Patch('books/:id')
  @Roles('admin', 'manager')
  updateBook(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateBookDto) {
    return this.booksService.updateBook(id, dto);
  }

  // ---- Buyurtmalar ----

  @Get('book-orders')
  @Roles('admin', 'manager', 'typography')
  listOrders(@Query('status') status?: string) {
    if (status && !(ORDER_STATUSES as readonly string[]).includes(status)) {
      throw new BadRequestException('Noto‘g‘ri holat.');
    }
    return this.booksService.listOrders(status);
  }

  @Get('book-orders/:id')
  @Roles('admin', 'manager', 'typography')
  findOrder(@Param('id', ParseIntPipe) id: number) {
    return this.booksService.findOrder(id);
  }

  @Post('book-orders')
  @Roles('admin', 'manager')
  createOrder(@Body() dto: CreateOrderDto, @Req() request: AuthenticatedRequest) {
    return this.booksService.createOrder(dto, request.user!.sub);
  }

  @Post('book-orders/:id/status')
  @Roles('admin', 'manager', 'typography')
  changeStatus(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ChangeStatusDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.booksService.changeStatus(id, dto, {
      id: request.user!.sub,
      role: request.user!.role,
    });
  }

  @Patch('book-orders/:id/pricing')
  @Roles('admin', 'manager', 'typography')
  setPricing(@Param('id', ParseIntPipe) id: number, @Body() dto: PricingDto) {
    return this.booksService.setPricing(id, dto);
  }

  @Patch('book-orders/:id/payment')
  @Roles('admin', 'manager')
  setPayment(@Param('id', ParseIntPipe) id: number, @Body() dto: PaymentDto) {
    return this.booksService.setPayment(id, dto);
  }
}
