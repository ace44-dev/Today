import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard, type AuthenticatedRequest } from '../auth/guards/jwt-auth.guard.js';
import { APP_ROLES, Roles } from '../auth/roles.js';
import { CreateFilialDto, FilialsService, UpdateFilialDto } from './filials.service.js';

@ApiTags('Filials')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('filials')
export class FilialsController {
  constructor(private readonly filials: FilialsService) {}

  /** Joriy foydalanuvchi ko'ra oladigan filiallar. */
  @Get('mine')
  @Roles(...APP_ROLES.filter((role) => role !== 'student'))
  mine(@Req() req: AuthenticatedRequest) {
    return this.filials.mine(req.user!);
  }

  @Get()
  @Roles('superadmin')
  list() {
    return this.filials.list();
  }

  @Post()
  @Roles('superadmin')
  create(@Body() dto: CreateFilialDto) {
    return this.filials.create(dto);
  }

  @Patch(':id')
  @Roles('superadmin')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateFilialDto) {
    return this.filials.update(id, dto);
  }
}
