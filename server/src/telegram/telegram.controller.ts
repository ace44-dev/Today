import { Body, Controller, Post } from '@nestjs/common';
import { IsString, MaxLength } from 'class-validator';
import { TelegramHrAuthService } from './telegram-hr-auth.service.js';
import { TelegramTeacherAuthService } from './telegram-teacher-auth.service.js';

class TelegramLoginDto {
  @IsString()
  @MaxLength(4096)
  initData: string;
}

@Controller('telegram/teacher')
export class TelegramController {
  constructor(private readonly teacherAuth: TelegramTeacherAuthService) {}

  @Post('login')
  login(@Body() dto: TelegramLoginDto) {
    return this.teacherAuth.login(dto.initData);
  }
}

@Controller('telegram/hr')
export class TelegramHrController {
  constructor(private readonly hrAuth: TelegramHrAuthService) {}

  @Post('login')
  login(@Body() dto: TelegramLoginDto) {
    return this.hrAuth.login(dto.initData);
  }
}
