import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { Roles } from '../auth/roles.js';
import { CurrentFilial } from '../filials/current-filial.js';
import { FilialOwned, FilialOwnedGuard } from '../filials/filial-owned.guard.js';
import type { FilialScope } from '../filials/filial-scope.js';
import { CreateRoomDto, RoomsService, UpdateRoomDto } from './rooms.service.js';

@ApiTags('Rooms')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, FilialOwnedGuard)
@FilialOwned('rooms')
@Controller('rooms')
export class RoomsController {
  constructor(private readonly roomsService: RoomsService) {}

  @Get()
  @Roles('superadmin', 'manager', 'head_manager', 'examiner', 'head_teacher')
  list(@CurrentFilial() scope: FilialScope) {
    return this.roomsService.list(scope);
  }

  @Post()
  @Roles('superadmin', 'manager', 'head_manager')
  create(@Body() dto: CreateRoomDto, @CurrentFilial() scope: FilialScope) {
    return this.roomsService.create(dto, scope);
  }

  @Patch(':id')
  @Roles('superadmin', 'manager', 'head_manager')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateRoomDto) {
    return this.roomsService.update(id, dto);
  }
}
