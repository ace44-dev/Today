import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Req,
  UseGuards,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  JwtAuthGuard,
  type AuthenticatedRequest,
} from '../auth/guards/jwt-auth.guard.js';
import { Roles, STAFF_ROLES } from '../auth/roles.js';
import { CurrentFilial } from '../filials/current-filial.js';
import type { FilialScope } from '../filials/filial-scope.js';
import { parsePage } from '../common/pagination.js';
import { CreateUserDto, SetAvatarDto, UpdateUserDto } from './dto/user.dto.js';
import { UsersService } from './users.service.js';

@ApiTags('Users')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Roles('superadmin')
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  list(
    @CurrentFilial() scope: FilialScope,
    @Query('q') q?: string,
    @Query('role') role?: string,
    @Query('exclude') exclude?: string,
    @Query('active') active?: string,
    @Query('filialId') filialId?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    return this.usersService.list({
      scope,
      filialId: Number(filialId) > 0 ? Number(filialId) : undefined,
      q,
      role,
      exclude: exclude ? exclude.split(',').map((r) => r.trim()).filter(Boolean) : undefined,
      active: active === 'true' ? true : active === 'false' ? false : undefined,
      paging: parsePage(page, pageSize),
    });
  }

  @Post()
  create(@Body() dto: CreateUserDto) {
    return this.usersService.create(dto);
  }

  /** Har xodim o'z oyligini ko'radi: belgilangan oylik, shu oyning HR hisobi va KPI. */
  @Get('me/pay')
  @Roles(...STAFF_ROLES)
  myPay(@Req() request: AuthenticatedRequest) {
    return this.usersService.myPay(request.user!.sub);
  }

  @Patch('me/avatar')
  @Roles(...STAFF_ROLES)
  setAvatar(@Body() dto: SetAvatarDto, @Req() request: AuthenticatedRequest) {
    return this.usersService.setAvatar(request.user!.sub, dto.avatarUrl ?? '');
  }

  @Post(':id/reset-password')
  resetPassword(@Param('id', ParseIntPipe) id: number) {
    return this.usersService.resetPassword(id);
  }

  @Patch(':id')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateUserDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.usersService.update(id, dto, request.user!.sub);
  }
}
