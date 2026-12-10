import { Body, Controller, Get, Param, ParseIntPipe, Post, Req, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsBoolean, IsInt, IsNotEmpty, IsOptional, IsString, MaxLength, Min, MinLength } from 'class-validator';
import { Type } from 'class-transformer';
import { RateLimit, RateLimitGuard } from '../common/rate-limit.guard.js';
import { StudentAuthGuard, type StudentRequestUser } from './student-auth.guard.js';
import { IsUploadPath } from '../uploads/upload-path.js';
import { StudentService } from './student.service.js';
import type { Request } from 'express';

class StudentLoginDto {
  @IsString() @IsNotEmpty() @MaxLength(20) accessCode!: string;
  @IsString() @IsNotEmpty() @MaxLength(100) password!: string;

  /** Mini-app ichidan kirilsa: Telegram `initData` (bildirishnomalar uchun hisobni bog'laydi). */
  @IsOptional() @IsString() @MaxLength(4096) initData?: string;
}

class ChangePasswordDto {
  @IsString() @IsNotEmpty() @MaxLength(100) currentPassword!: string;
  @IsString() @MinLength(6, { message: 'Yangi parol kamida 6 belgidan iborat bo‘lishi kerak.' }) @MaxLength(100) newPassword!: string;
}

class NotificationsDto {
  @IsBoolean() enabled!: boolean;
}

class SubmitHomeworkDto {
  @IsOptional() @IsString() @MaxLength(4000) answer: string = '';

  @IsUploadPath() fileUrl?: string;
}

class BuyItemDto {
  @Type(() => Number) @IsInt() @Min(1) itemId!: number;
}

type StudentRequest = Request & { user?: StudentRequestUser };

@ApiTags('Student')
@Controller('student')
export class StudentController {
  constructor(private readonly studentService: StudentService) {}

  @Post('login')
  @UseGuards(RateLimitGuard)
  @RateLimit(10, 60)
  @ApiOperation({ summary: 'O‘quvchi kodi + parol bilan kirish' })
  login(@Body() dto: StudentLoginDto) {
    return this.studentService.login(dto.accessCode, dto.password, dto.initData);
  }

  @Post('password')
  @UseGuards(StudentAuthGuard, RateLimitGuard)
  @RateLimit(5, 60)
  @ApiOperation({ summary: 'O‘quvchi parolini o‘zgartirish' })
  changePassword(@Req() request: StudentRequest, @Body() dto: ChangePasswordDto) {
    return this.studentService.changePassword(request.user!.sub, dto.currentPassword, dto.newPassword);
  }

  @Post('notifications')
  @UseGuards(StudentAuthGuard)
  setNotifications(@Req() request: StudentRequest, @Body() dto: NotificationsDto) {
    return this.studentService.setNotifications(request.user!.sub, dto.enabled);
  }

  @Post('telegram/unlink')
  @UseGuards(StudentAuthGuard)
  unlinkTelegram(@Req() request: StudentRequest) {
    return this.studentService.unlinkTelegram(request.user!.sub);
  }

  @Get('me')
  @UseGuards(StudentAuthGuard)
  me(@Req() request: StudentRequest) {
    return this.studentService.me(request.user!.sub);
  }

  @Get('dashboard')
  @UseGuards(StudentAuthGuard)
  dashboard(@Req() request: StudentRequest) {
    return this.studentService.dashboard(request.user!.sub);
  }

  @Get('account')
  @UseGuards(StudentAuthGuard)
  account(@Req() request: StudentRequest) {
    return this.studentService.account(request.user!.sub);
  }

  @Get('homework')
  @UseGuards(StudentAuthGuard)
  homework(@Req() request: StudentRequest) {
    return this.studentService.homework(request.user!.sub);
  }

  @Post('homework/:lessonId/submit')
  @UseGuards(StudentAuthGuard)
  submitHomework(
    @Req() request: StudentRequest,
    @Param('lessonId', ParseIntPipe) lessonId: number,
    @Body() dto: SubmitHomeworkDto,
  ) {
    return this.studentService.submitHomework(request.user!.sub, lessonId, dto.answer, dto.fileUrl);
  }

  @Get('shop')
  @UseGuards(StudentAuthGuard)
  shop(@Req() request: StudentRequest) {
    return this.studentService.shop(request.user!.sub);
  }

  @Post('shop/buy')
  @UseGuards(StudentAuthGuard)
  buy(@Req() request: StudentRequest, @Body() dto: BuyItemDto) {
    return this.studentService.buy(request.user!.sub, dto.itemId);
  }
}
