import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseIntPipe, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard, type AuthenticatedRequest } from '../auth/guards/jwt-auth.guard.js';
import { Roles } from '../auth/roles.js';
import { CurrentFilial } from '../filials/current-filial.js';
import type { FilialScope } from '../filials/filial-scope.js';
import { CreateThreadDto, PostDto, ThreadStatusDto } from './messages.dto.js';
import { MessagesService } from './messages.service.js';

const ID = new ParseIntPipe();

@ApiTags('Messages')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('messages')
export class MessagesController {
  constructor(private readonly messages: MessagesService) {}

  @Get()
  @Roles('superadmin', 'manager', 'head_manager', 'yurist', 'teacher')
  list(@Req() request: AuthenticatedRequest, @CurrentFilial() scope: FilialScope) {
    return this.messages.list(request.user!, scope);
  }

  @Post('threads')
  @Roles('teacher')
  create(@Body() dto: CreateThreadDto, @Req() request: AuthenticatedRequest, @CurrentFilial() scope: FilialScope) {
    return this.messages.createThread(dto, request.user!, scope);
  }

  @Post('threads/:id/posts')
  @Roles('superadmin', 'manager', 'head_manager', 'yurist', 'teacher')
  post(@Param('id', ID) id: number, @Body() dto: PostDto, @Req() request: AuthenticatedRequest, @CurrentFilial() scope: FilialScope) {
    return this.messages.post(id, dto, request.user!, scope);
  }

  @Post('threads/:id/status')
  @HttpCode(HttpStatus.OK)
  @Roles('superadmin', 'manager', 'head_manager', 'yurist')
  status(@Param('id', ID) id: number, @Body() dto: ThreadStatusDto, @Req() request: AuthenticatedRequest, @CurrentFilial() scope: FilialScope) {
    return this.messages.setStatus(id, dto.status, request.user!, scope);
  }

  @Post('threads/:id/seen')
  @HttpCode(HttpStatus.OK)
  @Roles('superadmin', 'manager', 'head_manager', 'yurist', 'teacher')
  seen(@Param('id', ID) id: number, @Req() request: AuthenticatedRequest, @CurrentFilial() scope: FilialScope) {
    return this.messages.markSeen(id, request.user!, scope);
  }
}
