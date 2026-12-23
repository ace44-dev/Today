import { Body, Controller, Delete, Get, Param, ParseIntPipe, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard, type AuthenticatedRequest } from '../auth/guards/jwt-auth.guard.js';
import { Roles } from '../auth/roles.js';
import { GuideDto } from './dto/guide.dto.js';
import { HrGuidesService } from './hr-guides.service.js';

/** Yo'riqnoma boshqaruvi (HR va superadmin). Xodim tomoni: `hr/me/guides`. */
@ApiTags('HR')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Roles('superadmin', 'hr')
@Controller('hr/guides')
export class HrGuidesController {
  constructor(private readonly guides: HrGuidesService) {}

  @Get()
  list() {
    return this.guides.list();
  }

  @Post()
  create(@Body() dto: GuideDto, @Req() request: AuthenticatedRequest) {
    return this.guides.create(dto, request.user!.sub);
  }

  @Patch(':id')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: GuideDto) {
    return this.guides.update(id, dto);
  }

  @Delete(':id')
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.guides.remove(id);
  }

  @Get(':id/viewers')
  viewers(@Param('id', ParseIntPipe) id: number) {
    return this.guides.viewers(id);
  }
}
