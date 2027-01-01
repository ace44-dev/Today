import { Body, Controller, Get, Param, ParseIntPipe, Post, Req, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsBoolean, IsInt, IsNotEmpty, IsOptional, IsString, MaxLength, Min, MinLength } from 'class-validator';
import { Type } from 'class-transformer';
import { RateLimit, RateLimitGuard } from '../common/rate-limit.guard.js';
import { StudentAuthGuard, type StudentRequestUser } from './student-auth.guard.js';
import { IsUploadPath } from '../uploads/upload-path.js';
import { StudentService } from './student.service.js';
import { TopicTestsService } from '../topic-tests/topic-tests.service.js';
import type { Request } from 'express';

class StudentLoginDto {
  @IsString() @IsNotEmpty() @MaxLength(20) accessCode!: string;
  @IsString() @IsNotEmpty() @MaxLength(100) password!: string;

  /** Mini-app ichidan kirilsa: Telegram `initData` (bildirishnomalar uchun hisobni bog'laydi). */
  @IsOptional() @IsString() @MaxLength(4096) initData?: string;
}

class PhoneScanDto {
  @IsString() @IsNotEmpty() @MaxLength(300) code!: string;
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
  constructor(private readonly studentService: StudentService, private readonly topicTestsService: TopicTestsService) {}

  @Post('login')
  @UseGuards(RateLimitGuard)
  @RateLimit(10, 60)
  @ApiOperation({ summary: 'Öquvçi kodi + parol bilan kiriş' })
  login(@Body() dto: StudentLoginDto) {
    return this.studentService.login(dto.accessCode, dto.password, dto.initData);
  }

  @Get('phone')
  @UseGuards(StudentAuthGuard)
  phoneToday(@Req() request: StudentRequest) {
    return this.studentService.phoneToday(request.user!.sub);
  }

  /** Telefon qutisi yonidagi QR kod ilovada skanerlandi. */
  @Post('phone')
  @UseGuards(StudentAuthGuard, RateLimitGuard)
  @RateLimit(20, 600)
  phoneHandin(@Req() request: StudentRequest, @Body() dto: PhoneScanDto) {
    return this.studentService.phoneHandin(request.user!.sub, dto.code);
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

  /** Uy vazifasi testlari: guruhda o'tilgan mavzular bo'yicha 3 daraja, o'z natijalari bilan. */
  @Get('topic-tests')
  @UseGuards(StudentAuthGuard)
  topicTests(@Req() request: StudentRequest) {
    return this.topicTestsService.forStudent(request.user!.sub);
  }

  @Get('topic-tests/:testId')
  @UseGuards(StudentAuthGuard)
  openTopicTest(@Req() request: StudentRequest, @Param('testId', ParseIntPipe) testId: number) {
    return this.topicTestsService.open(request.user!.sub, testId);
  }

  @Post('topic-tests/:testId/submit')
  @UseGuards(StudentAuthGuard, RateLimitGuard)
  @RateLimit(20, 60)
  submitTopicTest(@Req() request: StudentRequest, @Param('testId', ParseIntPipe) testId: number, @Body() body: { answers?: unknown }) {
    return this.topicTestsService.submit(request.user!.sub, testId, body?.answers);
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
