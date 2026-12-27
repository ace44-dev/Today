import { Body, Controller, Get, Post, Put, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsBoolean, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { Roles } from '../auth/roles.js';
import { HrBirthdayService } from './hr-birthday.service.js';

class BirthdaySettingsDto {
  @IsOptional() @IsBoolean() enabled?: boolean;
  @IsOptional() @IsString() @MaxLength(1000) template?: string;
  @IsOptional() @IsInt() @Min(0) @Max(23) sendHour?: number;
  @IsOptional() @IsBoolean() notifyHr?: boolean;
}

/** Tug'ilgan kun tabrigi sozlamalari (HR va Yoshulli). */
@ApiTags('HR')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Roles('superadmin', 'hr')
@Controller('hr/birthdays')
export class HrBirthdayController {
  constructor(private readonly birthdays: HrBirthdayService) {}

  @Get('settings')
  settings() { return this.birthdays.getSettings(); }

  @Put('settings')
  save(@Body() dto: BirthdaySettingsDto) { return this.birthdays.saveSettings(dto); }

  @Get('sent')
  sent() { return this.birthdays.sentThisYear(); }

  /** Hozir tekshirib yuborish (soat kutilmaydi): bugun tug'ilganlar hali tabriklanmagan bo'lsa. */
  @Post('run')
  run() { return this.birthdays.run(true); }
}
