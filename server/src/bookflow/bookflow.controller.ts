import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseIntPipe, Post, Put, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard, type AuthenticatedRequest } from '../auth/guards/jwt-auth.guard.js';
import { Roles } from '../auth/roles.js';
import { AdjustStockDto, CreatePrintOrderDto, CreateRequestDto, HandOutDto, PaidDto, PaymentTermDto, ShipRequestDto } from './bookflow.dto.js';
import { BookflowService } from './bookflow.service.js';

const ID = new ParseIntPipe();

@ApiTags('Bookflow')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('bookflow')
export class BookflowController {
  constructor(private readonly bookflow: BookflowService) {}

  @Get('state')
  @Roles('superadmin', 'manager', 'warehouse', 'branch')
  state(@Req() request: AuthenticatedRequest) {
    return this.bookflow.state(request.user!);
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
  receive(@Param('id', ID) id: number, @Req() request: AuthenticatedRequest) {
    return this.bookflow.receiveShipment(id, request.user!);
  }

  @Post('shipments/:id/paid')
  @HttpCode(HttpStatus.OK)
  @Roles('superadmin', 'warehouse')
  paid(@Param('id', ID) id: number, @Body() dto: PaidDto) {
    return this.bookflow.setShipmentPaid(id, dto.paid);
  }

  @Post('print-orders')
  @Roles('superadmin', 'warehouse')
  createPrintOrder(@Body() dto: CreatePrintOrderDto, @Req() request: AuthenticatedRequest) {
    return this.bookflow.createPrintOrder(dto, request.user!);
  }

  @Post('print-orders/:id/advance')
  @HttpCode(HttpStatus.OK)
  @Roles('superadmin', 'warehouse', 'publisher')
  advance(@Param('id', ID) id: number) {
    return this.bookflow.advancePrintOrder(id);
  }

  @Post('print-orders/:id/receive')
  @HttpCode(HttpStatus.OK)
  @Roles('superadmin', 'warehouse')
  receivePrint(@Param('id', ID) id: number) {
    return this.bookflow.receivePrintOrder(id);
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
