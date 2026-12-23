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

/** Filial xodimi faqat o'zi bergan buyurtmalarni ko'radi; boshqa rollar uchun cheklov yo'q. */
const ownerOf = (request: AuthenticatedRequest) =>
  request.user!.role === 'branch' ? request.user!.sub : undefined;

@ApiTags('Books')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller()
export class BooksController {
  constructor(private readonly booksService: BooksService) {}

  // ---- Katalog ----

  @Get('books')
  @Roles('superadmin', 'manager', 'head_manager', 'publisher', 'warehouse', 'branch')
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
  @Roles('superadmin', 'manager', 'head_manager')
  createBook(@Body() dto: CreateBookDto) {
    return this.booksService.createBook(dto);
  }

  @Patch('books/:id')
  @Roles('superadmin', 'manager', 'head_manager')
  updateBook(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateBookDto) {
    return this.booksService.updateBook(id, dto);
  }

  // ---- Buyurtmalar ----

  @Get('book-orders')
  @Roles('superadmin', 'manager', 'head_manager', 'publisher', 'warehouse', 'branch')
  listOrders(
    @Req() request: AuthenticatedRequest,
    @Query('status') status?: string,
    @Query('q') q?: string,
    @Query('payment') payment?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    if (status && status !== 'active' && !(ORDER_STATUSES as readonly string[]).includes(status)) {
      throw new BadRequestException('Notöğri holat.');
    }
    if (payment && !['paid', 'partial', 'unpaid'].includes(payment)) {
      throw new BadRequestException('Notöğri tölov holati.');
    }
    return this.booksService.listOrders(status, { q, payment, ownerId: ownerOf(request), paging: parsePage(page, pageSize) });
  }

  @Get('book-orders/counts')
  @Roles('superadmin', 'manager', 'head_manager', 'publisher', 'warehouse', 'branch')
  orderCounts(@Req() request: AuthenticatedRequest) {
    return this.booksService.orderCounts(ownerOf(request));
  }

  @Get('book-orders/:id')
  @Roles('superadmin', 'manager', 'head_manager', 'publisher', 'warehouse', 'branch')
  findOrder(@Param('id', ParseIntPipe) id: number, @Req() request: AuthenticatedRequest) {
    return this.booksService.findOrder(id, ownerOf(request));
  }

  @Post('book-orders')
  @Roles('superadmin', 'manager', 'head_manager', 'warehouse', 'branch')
  createOrder(@Body() dto: CreateOrderDto, @Req() request: AuthenticatedRequest) {
    return this.booksService.createOrder(dto, request.user!.sub);
  }

  @Post('book-orders/:id/status')
  @Roles('superadmin', 'manager', 'head_manager', 'publisher', 'warehouse', 'branch')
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
  @Roles('superadmin', 'manager', 'head_manager', 'publisher')
  setPricing(@Param('id', ParseIntPipe) id: number, @Body() dto: PricingDto) {
    return this.booksService.setPricing(id, dto);
  }

  @Patch('book-orders/:id/payment')
  @Roles('superadmin', 'manager', 'head_manager', 'warehouse')
  setPayment(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: PaymentDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.booksService.setPayment(id, dto, request.user!.sub);
  }
}
