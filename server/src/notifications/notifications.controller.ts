import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ArrayMaxSize, IsArray, IsOptional, IsUUID } from 'class-validator';
import {
  JwtAuthGuard,
  type AuthenticatedRequest,
} from '../auth/guards/jwt-auth.guard.js';
import { Roles } from '../auth/roles.js';
import { RateLimit, RateLimitGuard } from '../common/rate-limit.guard.js';
import { NotificationsService } from './notifications.service.js';
import { CurrentFilial } from '../filials/current-filial.js';
import type { FilialScope } from '../filials/filial-scope.js';

export class DebtRemindersDto {
  /** Berilmasa — barcha qarzdorlarga. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(200)
  @IsUUID('all', { each: true })
  studentIds?: string[];
}

@ApiTags('Notifications')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get()
  @Roles('superadmin', 'manager', 'head_manager', 'yurist', 'accountant', 'chief_accountant')
  list(@CurrentFilial() scope: FilialScope, @Query('limit') limit?: string) {
    return this.notificationsService.list(Number(limit) || 100, scope);
  }

  @Post('debt-reminders')
  @Roles('superadmin', 'manager', 'head_manager', 'accountant', 'chief_accountant')
  @UseGuards(RateLimitGuard)
  @RateLimit(10, 60)
  @HttpCode(HttpStatus.OK)
  sendDebtReminders(@Body() dto: DebtRemindersDto, @Req() request: AuthenticatedRequest, @CurrentFilial() scope: FilialScope) {
    return this.notificationsService.sendDebtReminders(dto.studentIds, request.user!.sub, scope);
  }
}
