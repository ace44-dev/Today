import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { JwtAuthGuard, type AuthenticatedRequest } from '../auth/guards/jwt-auth.guard.js';
import { Roles } from '../auth/roles.js';
import { RateLimit, RateLimitGuard } from '../common/rate-limit.guard.js';
import { StudentAuthGuard, type StudentRequestUser } from '../student/student-auth.guard.js';
import { QualityService } from './quality.service.js';
import { SupportSlotsService } from './support-slots.service.js';

type StudentRequest = Request & { user?: StudentRequestUser };
// Savollarni ko'rish (Yoshulli Sozlamalari); o'zgartirish faqat superadmin.
const LEADERS = ['superadmin', 'head_teacher', 'manager', 'head_manager'] as const;

/** O'quvchi: so'rovnoma va support slotlari. */
@ApiTags('Student quality')
@Controller('student')
export class StudentQualityController {
  constructor(private readonly quality: QualityService, private readonly slots: SupportSlotsService) {}

  @Get('feedback/pending')
  @UseGuards(StudentAuthGuard)
  pending(@Req() r: StudentRequest) { return this.quality.pendingFor(r.user!.sub); }

  @Post('feedback')
  @UseGuards(StudentAuthGuard, RateLimitGuard)
  @RateLimit(30, 60)
  submit(@Req() r: StudentRequest, @Body() body: { target?: string; refId?: string; answers?: unknown }) {
    return this.quality.submit(r.user!.sub, body);
  }

  /** Xohlagan payt fikr bildirish: kim haqida yozish mumkinligi va yuborish. */
  @Get('feedback/people')
  @UseGuards(StudentAuthGuard)
  people(@Req() r: StudentRequest) { return this.quality.commentPeople(r.user!.sub); }

  @Post('feedback/comment')
  @UseGuards(StudentAuthGuard, RateLimitGuard)
  @RateLimit(10, 60)
  comment(@Req() r: StudentRequest, @Body() body: { subjectUserId?: unknown; text?: unknown }) {
    return this.quality.freeComment(r.user!.sub, body);
  }

  @Get('support-slots')
  @UseGuards(StudentAuthGuard)
  supportSlots(@Req() r: StudentRequest) { return this.slots.forStudent(r.user!.sub); }

  @Post('support-slots')
  @UseGuards(StudentAuthGuard, RateLimitGuard)
  @RateLimit(20, 60)
  book(@Req() r: StudentRequest, @Body() body: { supportUserId?: unknown; date?: unknown; hour?: unknown }) {
    return this.slots.book(r.user!.sub, body);
  }

  @Post('support-slots/:id/cancel')
  @UseGuards(StudentAuthGuard)
  cancel(@Req() r: StudentRequest, @Param('id', ParseIntPipe) id: number) { return this.slots.cancel(r.user!.sub, id); }
}

/** Xodim: haftalik so'rovnoma va support yozuvlari; rahbariyat: "Sifat" hisoboti va sozlamalar. */
@ApiTags('Quality')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller()
export class QualityController {
  constructor(private readonly quality: QualityService, private readonly slots: SupportSlotsService) {}

  @Get('staff/weekly-reviews')
  @Roles('teacher', 'support_teacher')
  async myWeek(@Req() r: AuthenticatedRequest) {
    await this.quality.ensureWeek();
    return this.quality.myWeek(r.user!.sub);
  }

  @Put('staff/weekly-reviews/:id')
  @Roles('teacher', 'support_teacher')
  saveReview(@Req() r: AuthenticatedRequest, @Param('id', ParseIntPipe) id: number, @Body() body: Record<string, unknown>) {
    return this.quality.saveReview(r.user!.sub, id, body);
  }

  @Get('staff/support-bookings')
  @Roles('support_teacher')
  bookings(@Req() r: AuthenticatedRequest) { return this.slots.mine(r.user!.sub); }

  /** Xodim kartasi (HR, Yoshulli): o'quvchilar shu xodim haqida bergan javoblari. */
  @Get('quality/ratings/:userId')
  @Roles('superadmin', 'hr')
  ratings(@Param('userId', ParseIntPipe) userId: number, @Query('days') days?: string) {
    const d = Number(days);
    return this.quality.ratingsFor(userId, [30, 90, 365].includes(d) ? d : 90);
  }

  @Get('quality/settings')
  @Roles(...LEADERS)
  async settings() { return { ...(await this.quality.settings()), questions: await this.quality.questions() }; }

  @Put('quality/settings')
  @Roles('superadmin')
  saveSettings(@Body() body: { coinPerSurvey?: number; slotCapacity?: number }) { return this.quality.saveSettings(body); }

  @Post('quality/questions')
  @Roles('superadmin')
  addQuestion(@Body() body: { target?: string; text?: string }) { return this.quality.addQuestion(body); }

  @Patch('quality/questions/:id')
  @Roles('superadmin')
  updateQuestion(@Param('id', ParseIntPipe) id: number, @Body() body: { text?: string; isActive?: boolean }) { return this.quality.updateQuestion(id, body); }
}
