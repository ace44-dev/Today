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
import { parsePage } from '../common/pagination.js';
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
  @Roles('admin', 'manager', 'publisher')
  listBooks(
    @Query('q') q?: string,
    @Query('category') category?: string,
    @Query('active') active?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    return this.booksService.listBooks({
      q,
      category,
      active: active === 'true' ? true : active === 'false' ? false : undefined,
      paging: parsePage(page, pageSize),
    });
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
  @Roles('admin', 'manager', 'publisher')
  listOrders(
    @Query('status') status?: string,
    @Query('q') q?: string,
    @Query('payment') payment?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    if (status && status !== 'active' && !(ORDER_STATUSES as readonly string[]).includes(status)) {
      throw new BadRequestException('Noto‘g‘ri holat.');
    }
    if (payment && !['paid', 'partial', 'unpaid'].includes(payment)) {
      throw new BadRequestException('Noto‘g‘ri to‘lov holati.');
    }
    return this.booksService.listOrders(status, { q, payment, paging: parsePage(page, pageSize) });
  }

  @Get('book-orders/counts')
  @Roles('admin', 'manager', 'publisher')
  orderCounts() {
    return this.booksService.orderCounts();
  }

  @Get('book-orders/:id')
  @Roles('admin', 'manager', 'publisher')
  findOrder(@Param('id', ParseIntPipe) id: number) {
    return this.booksService.findOrder(id);
  }

  @Post('book-orders')
  @Roles('admin', 'manager')
  createOrder(@Body() dto: CreateOrderDto, @Req() request: AuthenticatedRequest) {
    return this.booksService.createOrder(dto, request.user!.sub);
  }

  @Post('book-orders/:id/status')
  @Roles('admin', 'manager', 'publisher')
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
  @Roles('admin', 'manager', 'publisher')
  setPricing(@Param('id', ParseIntPipe) id: number, @Body() dto: PricingDto) {
    return this.booksService.setPricing(id, dto);
  }

  @Patch('book-orders/:id/payment')
  @Roles('admin', 'manager')
  setPayment(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: PaymentDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.booksService.setPayment(id, dto, request.user!.sub);
  }
}
