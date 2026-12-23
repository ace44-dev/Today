import { CurrentFilial } from '../filials/current-filial.js';
import { FilialOwned, FilialOwnedGuard } from '../filials/filial-owned.guard.js';
import type { FilialScope } from '../filials/filial-scope.js';
import { Body, Controller, Delete, Get, Param, ParseIntPipe, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard, type AuthenticatedRequest } from '../auth/guards/jwt-auth.guard.js';
import { Roles } from '../auth/roles.js';
import {
  AttachmentDto, ContactDto, CreateCaseDto, FailCaseDto, NoteDto, PromiseDto, PromiseStatusDto, ResolveCaseDto, StageDto,
} from './legal.dto.js';
import { LegalService } from './legal.service.js';

const ID = new ParseIntPipe();

@ApiTags('Legal')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, FilialOwnedGuard)
@FilialOwned('legal_cases')
@Controller('legal/cases')
export class LegalController {
  constructor(private readonly legal: LegalService) {}

  @Get()
  @Roles('superadmin', 'manager', 'head_manager', 'yurist', 'accountant', 'chief_accountant')
  list(@CurrentFilial() scope: FilialScope) {
    return this.legal.list(scope);
  }

  // Shikoyatni moliya (superadmin/menejer/buxgalter) yuboradi.
  @Post()
  @Roles('superadmin', 'manager', 'head_manager', 'accountant', 'chief_accountant')
  create(@Body() dto: CreateCaseDto, @Req() request: AuthenticatedRequest, @CurrentFilial() scope: FilialScope) {
    return this.legal.create(dto, request.user!.sub, scope);
  }

  // Quyidagilarni yurist va superadmin bajaradi.
  @Post(':id/take')
  @Roles('superadmin', 'yurist')
  take(@Param('id', ID) id: number, @Req() request: AuthenticatedRequest) {
    return this.legal.take(id, request.user!.sub);
  }

  @Post(':id/notes')
  @Roles('superadmin', 'yurist')
  note(@Param('id', ID) id: number, @Body() dto: NoteDto, @Req() request: AuthenticatedRequest) {
    return this.legal.addNote(id, dto, request.user!.sub);
  }

  @Post(':id/resolve')
  @Roles('superadmin', 'yurist')
  resolve(@Param('id', ID) id: number, @Body() dto: ResolveCaseDto, @Req() request: AuthenticatedRequest) {
    return this.legal.resolve(id, dto, request.user!.sub);
  }

  @Post(':id/fail')
  @Roles('superadmin', 'yurist')
  fail(@Param('id', ID) id: number, @Body() dto: FailCaseDto, @Req() request: AuthenticatedRequest) {
    return this.legal.fail(id, dto, request.user!.sub);
  }

  @Post(':id/reopen')
  @Roles('superadmin', 'yurist')
  reopen(@Param('id', ID) id: number) {
    return this.legal.reopen(id);
  }

  // Bonusni faqat superadmin to'lagan deb belgilaydi.
  @Post(':id/bonus-paid')
  @Roles('superadmin')
  bonusPaid(@Param('id', ID) id: number) {
    return this.legal.markBonusPaid(id);
  }

  @Patch(':id/stage')
  @Roles('superadmin', 'yurist')
  stage(@Param('id', ID) id: number, @Body() dto: StageDto) {
    return this.legal.setStage(id, dto.stage);
  }

  @Post(':id/contacts')
  @Roles('superadmin', 'yurist')
  contact(@Param('id', ID) id: number, @Body() dto: ContactDto, @Req() request: AuthenticatedRequest) {
    return this.legal.addContact(id, dto, request.user!.sub);
  }

  @Post(':id/promises')
  @Roles('superadmin', 'yurist')
  promise(@Param('id', ID) id: number, @Body() dto: PromiseDto) {
    return this.legal.addPromise(id, dto);
  }

  @Patch(':id/promises/:promiseId')
  @Roles('superadmin', 'yurist')
  promiseStatus(@Param('id', ID) id: number, @Param('promiseId', ID) promiseId: number, @Body() dto: PromiseStatusDto) {
    return this.legal.setPromiseStatus(id, promiseId, dto.status);
  }

  @Post(':id/attachments')
  @Roles('superadmin', 'yurist', 'manager', 'head_manager')
  attach(@Param('id', ID) id: number, @Body() dto: AttachmentDto, @Req() request: AuthenticatedRequest) {
    return this.legal.addAttachment(id, dto, request.user!.sub);
  }

  @Delete(':id/attachments/:attachmentId')
  @Roles('superadmin', 'yurist')
  detach(@Param('id', ID) id: number, @Param('attachmentId', ID) attachmentId: number) {
    return this.legal.removeAttachment(id, attachmentId);
  }
}
