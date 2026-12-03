import { Body, Controller, Post } from '@nestjs/common';
import { IsString, MaxLength } from 'class-validator';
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
