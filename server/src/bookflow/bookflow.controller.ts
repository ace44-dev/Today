import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseIntPipe, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard, type AuthenticatedRequest } from '../auth/guards/jwt-auth.guard.js';
import { Roles } from '../auth/roles.js';
import { CurrentFilial } from '../filials/current-filial.js';
import type { FilialScope } from '../filials/filial-scope.js';
import { AdjustStockDto, CollectDto, CreatePrintOrderDto, CreateRequestDto, DecidePaymentDto, HandOutDto, PaymentTermDto, ReceiveDto, RecordPaymentDto, ShipRequestDto, SupplierPaymentDto } from './bookflow.dto.js';
import { BookflowService } from './bookflow.service.js';

const ID = new ParseIntPipe();

@ApiTags('Bookflow')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('bookflow')
export class BookflowController {
  constructor(private readonly bookflow: BookflowService) {}

  @Get('state')
  @Roles('superadmin', 'manager', 'head_manager', 'warehouse', 'branch')
  state(@Req() request: AuthenticatedRequest, @CurrentFilial() filial: FilialScope) {
    return this.bookflow.state(request.user!, filial);
  }

  @Get('print-orders')
  @Roles('superadmin', 'warehouse', 'publisher')
  printOrders() {
    return this.bookflow.printOrdersForPublisher();
  }

  @Post('requests')
  @Roles('superadmin', 'branch')
  createRequest(@Body() dto: CreateRequestDto, @Req() request: AuthenticatedRequest) {
    return this.bookflow.createRequest(dto, request.user!);
  }

  @Post('requests/:id/cancel')
  @HttpCode(HttpStatus.OK)
  @Roles('superadmin', 'branch')
  cancelRequest(@Param('id', ID) id: number, @Req() request: AuthenticatedRequest) {
    return this.bookflow.cancelRequest(id, request.user!);
  }

  @Post('requests/:id/ship')
  @Roles('superadmin', 'warehouse')
  ship(@Param('id', ID) id: number, @Body() dto: ShipRequestDto) {
    return this.bookflow.shipRequest(id, dto);
  }

  @Post('shipments/:id/receive')
  @HttpCode(HttpStatus.OK)
  @Roles('superadmin', 'branch')
  receive(@Param('id', ID) id: number, @Body() dto: ReceiveDto, @Req() request: AuthenticatedRequest) {
    return this.bookflow.receiveShipment(id, request.user!, dto);
  }

  /** Filial pulni kimga bera oladi: ombor, bosh moliyachi, filial moliyachisi. */
  @Get('payments/receivers')
  @Roles('superadmin', 'branch')
  receivers(@Query('branchId') branchId: string, @Req() request: AuthenticatedRequest) {
    return this.bookflow.paymentReceivers(String(branchId ?? ''), request.user!);
  }

  /** Filial "berdim" deydi; oluvchi "oldim" bosgandagina qarz kamayadi. */
  @Post('payments')
  @Roles('superadmin', 'branch')
  recordPayment(@Body() dto: RecordPaymentDto, @Req() request: AuthenticatedRequest) {
    return this.bookflow.recordPayment(dto, request.user!);
  }

  /** Menga berilgan kitob pullari (ombor, bosh moliyachi, moliyachi). */
  @Get('payments/incoming')
  @Roles('superadmin', 'warehouse', 'chief_accountant', 'accountant')
  incoming(@Req() request: AuthenticatedRequest) {
    return this.bookflow.incomingPayments(request.user!);
  }

  @Post('payments/:id/decide')
  @HttpCode(HttpStatus.OK)
  @Roles('superadmin', 'warehouse', 'chief_accountant', 'accountant')
  decidePayment(@Param('id', ID) id: number, @Body() dto: DecidePaymentDto, @Req() request: AuthenticatedRequest) {
    return this.bookflow.decidePayment(id, dto.accept, dto.note ?? '', request.user!);
  }

  @Post('payments/:id/void')
  @HttpCode(HttpStatus.OK)
  @Roles('superadmin', 'branch')
  voidPayment(@Param('id', ID) id: number, @Req() request: AuthenticatedRequest) {
    return this.bookflow.voidPayment(id, request.user!);
  }

  /** Ombor ↔ nashriyot hisobi: nashriyotga qarz, to'lovlar (nashriyot faqat ko'radi). */
  @Get('supplier')
  @Roles('superadmin', 'warehouse', 'publisher')
  supplier() {
    return this.bookflow.supplierLedger();
  }

  @Post('supplier/payments')
  @Roles('superadmin', 'warehouse')
  recordSupplierPayment(@Body() dto: SupplierPaymentDto, @Req() request: AuthenticatedRequest) {
    return this.bookflow.recordSupplierPayment(dto, request.user!);
  }

  /** Naşriyot: ombor bergan pulni "oldim" / "olmadim" deydi. */
  @Post('supplier/payments/:id/decide')
  @HttpCode(HttpStatus.OK)
  @Roles('superadmin', 'publisher')
  decideSupplierPayment(@Param('id', ID) id: number, @Body() dto: DecidePaymentDto, @Req() request: AuthenticatedRequest) {
    return this.bookflow.decideSupplierPayment(id, dto.accept, dto.note ?? '', request.user!);
  }

  @Post('supplier/payments/:id/void')
  @HttpCode(HttpStatus.OK)
  @Roles('superadmin', 'warehouse')
  voidSupplierPayment(@Param('id', ID) id: number, @Req() request: AuthenticatedRequest) {
    return this.bookflow.voidSupplierPayment(id, request.user!);
  }

  @Get('students')
  @Roles('superadmin', 'warehouse', 'branch')
  students(@Query('q') q = '') {
    return this.bookflow.searchStudents(String(q).slice(0, 80));
  }

  @Post('sales/:id/void')
  @HttpCode(HttpStatus.OK)
  @Roles('superadmin', 'branch')
  voidSale(@Param('id', ID) id: number, @Req() request: AuthenticatedRequest) {
    return this.bookflow.voidSale(id, request.user!);
  }

  @Post('sales/:id/collect')
  @HttpCode(HttpStatus.OK)
  @Roles('superadmin', 'branch')
  collect(@Param('id', ID) id: number, @Body() dto: CollectDto, @Req() request: AuthenticatedRequest) {
    return this.bookflow.collectSale(id, dto, request.user!);
  }

  @Post('print-orders')
  @Roles('superadmin', 'warehouse')
  createPrintOrder(@Body() dto: CreatePrintOrderDto, @Req() request: AuthenticatedRequest) {
    return this.bookflow.createPrintOrder(dto, request.user!);
  }

  @Post('print-orders/:id/advance')
  @HttpCode(HttpStatus.OK)
  @Roles('superadmin', 'publisher')
  advance(@Param('id', ID) id: number) {
    return this.bookflow.advancePrintOrder(id);
  }

  @Post('print-orders/:id/receive')
  @HttpCode(HttpStatus.OK)
  @Roles('superadmin', 'warehouse')
  receivePrint(@Param('id', ID) id: number, @Body() dto: ReceiveDto) {
    return this.bookflow.receivePrintOrder(id, dto);
  }

  @Post('hand-out')
  @HttpCode(HttpStatus.OK)
  @Roles('superadmin', 'branch')
  handOut(@Body() dto: HandOutDto, @Req() request: AuthenticatedRequest) {
    return this.bookflow.handOut(dto, request.user!);
  }

  @Post('stock/adjust')
  @HttpCode(HttpStatus.OK)
  @Roles('superadmin', 'warehouse')
  adjust(@Body() dto: AdjustStockDto) {
    return this.bookflow.adjustStock(dto);
  }

  @Put('payment-term')
  @Roles('superadmin', 'warehouse')
  term(@Body() dto: PaymentTermDto) {
    return this.bookflow.setPaymentTermDays(dto.days);
  }
}
