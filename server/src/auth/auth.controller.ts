import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';

import {
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';

import { AuthService } from './auth.service.js';
import { LoginDto } from './dto/login.dto.js';
import { ChangePasswordDto } from './dto/change-password.dto.js';
import { PairTabletDto } from './dto/pair-tablet.dto.js';
import {
  JwtAuthGuard,
  type AuthenticatedRequest,
} from './guards/jwt-auth.guard.js';
import { Roles } from './roles.js';
import { RateLimit, RateLimitGuard } from '../common/rate-limit.guard.js';

@ApiTags('Authentication')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
  ) {}

  @Post('login')
  @UseGuards(RateLimitGuard)
  @RateLimit(20, 60)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Admin yoki modul xodimi tizimga kirişi',
  })
  login(@Body() dto: LoginDto) {
    return this.authService.login(dto);
  }

  @Post('tablet-pair')
  @UseGuards(RateLimitGuard)
  @RateLimit(10, 60)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Planşetni bir martalik kod bilan ulaş' })
  pairTablet(@Body() dto: PairTabletDto) {
    return this.authService.pairTablet(dto);
  }

  @Get('impersonate/targets')
  @Roles('superadmin')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Yoshulli kira oladigan xodimlar' })
  impersonationTargets(@Req() request: AuthenticatedRequest) {
    if (request.user?.imp) throw new ForbiddenException('Avval admin panelga qayting.');
    return this.authService.impersonationTargets();
  }

  @Post('impersonate/:userId')
  @Roles('superadmin')
  @UseGuards(JwtAuthGuard, RateLimitGuard)
  @RateLimit(30, 60)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Yoshulli parolsiz xodim paneliga kiradi' })
  impersonate(@Param('userId', ParseIntPipe) userId: number, @Req() request: AuthenticatedRequest) {
    if (request.user?.imp) throw new ForbiddenException('Avval admin panelga qayting.');
    return this.authService.impersonate(request.user!.sub, userId);
  }

  @Post('change-password')
  @Roles('superadmin', 'manager', 'head_manager', 'examiner', 'publisher', 'teacher', 'accountant', 'chief_accountant', 'author', 'warehouse', 'branch', 'yurist', 'support_teacher', 'hr', 'head_teacher')
  @UseGuards(JwtAuthGuard, RateLimitGuard)
  @RateLimit(5, 60)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Öz parolini almaştiriş (öçirilgan: faqat superadmin almaştiradi)' })
  changePassword(
    @Body() _dto: ChangePasswordDto,
    @Req() _request: AuthenticatedRequest,
  ): never {
    // Qoida: hech kim o'z parolini o'zi o'zgartirmaydi; parolni faqat superadmin almashtiradi (Xodimlar sahifasi).
    throw new ForbiddenException('Parolni faqat superadmin almaştiradi. Unga murojaat qiling.');
  }
}
