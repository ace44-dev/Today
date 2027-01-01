import { BadRequestException, Body, Controller, Get, Param, ParseIntPipe, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsBoolean, IsOptional } from 'class-validator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { Roles } from '../auth/roles.js';
import { CurrentFilial } from '../filials/current-filial.js';
import type { FilialScope } from '../filials/filial-scope.js';
import { phoneDay } from './phone-box.js';
import { PhonesService } from './phones.service.js';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export class PhoneAnswersDto {
  @IsOptional() @IsBoolean()
  hasPhone?: boolean | null;

  @IsOptional() @IsBoolean()
  bringsPhone?: boolean | null;
}

@ApiTags('Phones')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Roles('superadmin', 'manager', 'head_manager', 'head_teacher')
@Controller('attendance/phones')
export class PhonesController {
  constructor(private readonly phones: PhonesService) {}

  @Get()
  report(@CurrentFilial() scope: FilialScope, @Query('date') date?: string) {
    if (date !== undefined && !DATE.test(date)) throw new BadRequestException('Sana YYYY-MM-DD körinişida bölsin.');
    return this.phones.report(date ?? phoneDay(), scope);
  }

  @Put('students/:studentId')
  @Roles('superadmin', 'manager', 'head_manager')
  setAnswers(@Param('studentId', ParseIntPipe) studentId: number, @Body() dto: PhoneAnswersDto, @CurrentFilial() scope: FilialScope) {
    return this.phones.setAnswers(studentId, dto.hasPhone ?? null, dto.bringsPhone ?? null, scope);
  }
}
