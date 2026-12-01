import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';

import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';

import { ApplicationsService } from './applications.service.js';

import { CreateApplicationDto } from './dto/create-application.dto.js';
import { UpdateApplicationStatusDto } from './dto/update-application-status.dto.js';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RateLimit, RateLimitGuard } from '../common/rate-limit.guard.js';

@ApiTags('Applications')
@Controller('applications')
export class ApplicationsController {
  constructor(
    private readonly applicationsService: ApplicationsService,
  ) {}

  /**
   * Barcha arizalarni olish.
   * Faqat admin foydalanishi mumkin.
   */
  @Get()
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Barcha arizalar ro‘yxatini olish',
  })
  @ApiUnauthorizedResponse({
    description: 'Admin avtorizatsiyasidan o‘tmagan.',
  })
  findAll() {
    return this.applicationsService.findAll();
  }

  /**
   * Arizalar statistikasini olish.
   * Faqat admin foydalanishi mumkin.
   */
  @Get('stats')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Arizalar statistikasini olish',
  })
  @ApiUnauthorizedResponse({
    description: 'Admin avtorizatsiyasidan o‘tmagan.',
  })
  getStats() {
    return this.applicationsService.getStats();
  }

  /**
   * Saytdan yangi ariza yuborish.
   * Ommaviy endpoint.
   */
  @Post()
  @UseGuards(RateLimitGuard)
  @RateLimit(5, 60)
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Kursga yozilish uchun ariza yuborish',
  })
  @ApiCreatedResponse({
    description: 'Ariza muvaffaqiyatli qabul qilindi.',
  })
  @ApiBadRequestResponse({
    description: 'Yuborilgan ma’lumotlar noto‘g‘ri.',
  })
  create(@Body() dto: CreateApplicationDto) {
    return this.applicationsService.create(dto);
  }

  /**
   * Ariza holatini yangilash.
   * Faqat admin foydalanishi mumkin.
   */
  @Patch(':id/status')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Ariza holatini yangilash',
  })
  @ApiUnauthorizedResponse({
    description: 'Admin avtorizatsiyasidan o‘tmagan.',
  })
  updateStatus(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateApplicationStatusDto,
  ) {
    return this.applicationsService.updateStatus(
      id,
      dto.status,
    );
  }
}
