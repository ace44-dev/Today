import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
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
  @RateLimit(8, 60)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Admin tizimga kirishi',
  })
  login(@Body() dto: LoginDto) {
    return this.authService.login(dto);
  }

  @Post('change-password')
  @Roles('admin', 'manager', 'examiner', 'typography')
  @UseGuards(JwtAuthGuard, RateLimitGuard)
  @RateLimit(5, 60)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'O‘z parolini almashtirish' })
  changePassword(
    @Body() dto: ChangePasswordDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.authService.changePassword(request.user!.sub, dto);
  }
}
