import { Body, Controller, Delete, Get, Param, ParseIntPipe, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { Roles } from '../auth/roles.js';
import { CreateShopItemDto, ShopService, UpdateShopItemDto } from './shop.service.js';

/** O'quvchi do'koni sovg'alarini boshqarish (menejer paneli). */
@ApiTags('Shop')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
// Do'konni (coin, vaucherlar) bosh menejer boshqaradi.
@Roles('superadmin', 'head_manager')
@Controller('shop-items')
export class ShopController {
  constructor(private readonly shop: ShopService) {}

  @Get()
  list() {
    return this.shop.list();
  }

  @Post()
  create(@Body() dto: CreateShopItemDto) {
    return this.shop.create(dto);
  }

  @Patch(':id')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateShopItemDto) {
    return this.shop.update(id, dto);
  }

  @Delete(':id')
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.shop.remove(id);
  }
}
