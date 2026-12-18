import { CurrentFilial } from '../filials/current-filial.js';
import { FilialOwned, FilialOwnedGuard } from '../filials/filial-owned.guard.js';
import type { FilialScope } from '../filials/filial-scope.js';
import { AssignFilialDto } from './dto/assign-filial.dto.js';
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
  Query,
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
import { parsePage } from '../common/pagination.js';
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
    summary: 'Barça arizalar röyxatini oliş',
  })
  @ApiUnauthorizedResponse({
    description: 'Admin avtorizatsiyasidan ötmagan.',
  })
  findAll(
    @CurrentFilial() scope: FilialScope,
    @Query('q') q?: string,
    @Query('status') status?: string,
    @Query('type') type?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    return this.applicationsService.findAll({ q, status, type, paging: parsePage(page, pageSize) }, scope);
  }

  /**
   * Arizalar statistikasini olish.
   * Faqat admin foydalanishi mumkin.
   */
  @Get('stats')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Arizalar statistikasini oliş',
  })
  @ApiUnauthorizedResponse({
    description: 'Admin avtorizatsiyasidan ötmagan.',
  })
  getStats(@CurrentFilial() scope: FilialScope) {
    return this.applicationsService.getStats(scope);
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
    summary: 'Kursga yoziliş uçun ariza yuboriş',
  })
  @ApiCreatedResponse({
    description: 'Ariza muvaffaqiyatli qabul qilindi.',
  })
  @ApiBadRequestResponse({
    description: 'Yuborilgan ma’lumotlar notöğri.',
  })
  create(@Body() dto: CreateApplicationDto) {
    return this.applicationsService.create(dto);
  }

  /**
   * Ariza holatini yangilash.
   * Faqat admin foydalanishi mumkin.
   */
  @Patch(':id/status')
  @UseGuards(JwtAuthGuard, FilialOwnedGuard)
  @FilialOwned('applications')
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Ariza holatini yangilaş',
  })
  @ApiUnauthorizedResponse({
    description: 'Admin avtorizatsiyasidan ötmagan.',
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

  /** Saytdan kelgan arizani filialga biriktirish. */
  @Patch(':id/filial')
  @UseGuards(JwtAuthGuard, FilialOwnedGuard)
  @FilialOwned('applications')
  @ApiBearerAuth()
  assignFilial(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: AssignFilialDto,
    @CurrentFilial() scope: FilialScope,
  ) {
    return this.applicationsService.assignFilial(id, dto.filialId, scope);
  }
}
