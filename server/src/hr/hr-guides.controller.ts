import { Body, Controller, Delete, Get, Param, ParseIntPipe, Patch, Post, Put, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard, type AuthenticatedRequest } from '../auth/guards/jwt-auth.guard.js';
import { Roles } from '../auth/roles.js';
import { GuideDto, LessonDto, LessonOrderDto, PositionGuidesDto } from './dto/guide.dto.js';
import { HrGuidesService } from './hr-guides.service.js';

/** Yo'riqnoma (onlayn kurslar) boshqaruvi: HR va superadmin. Xodim tomoni: `hr/me/guides`. */
@ApiTags('HR')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Roles('superadmin', 'hr')
@Controller('hr/guides')
export class HrGuidesController {
  constructor(private readonly guides: HrGuidesService) {}

  @Get()
  list() {
    return this.guides.list();
  }

  @Post()
  create(@Body() dto: GuideDto, @Req() request: AuthenticatedRequest) {
    return this.guides.create(dto, request.user!.sub);
  }

  /** Lavozim bilishi kerak bo'lgan bo'limlar (masalan menejerga moliya va sotuv). */
  @Put('positions/:positionId')
  setPositionGuides(@Param('positionId', ParseIntPipe) positionId: number, @Body() dto: PositionGuidesDto) {
    return this.guides.setPositionGuides(positionId, dto.guideIds);
  }

  @Patch('lessons/:lessonId')
  updateLesson(@Param('lessonId', ParseIntPipe) lessonId: number, @Body() dto: LessonDto) {
    return this.guides.updateLesson(lessonId, dto);
  }

  @Delete('lessons/:lessonId')
  removeLesson(@Param('lessonId', ParseIntPipe) lessonId: number) {
    return this.guides.removeLesson(lessonId);
  }

  @Get(':id')
  get(@Param('id', ParseIntPipe) id: number) {
    return this.guides.get(id);
  }

  @Patch(':id')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: GuideDto) {
    return this.guides.update(id, dto);
  }

  @Delete(':id')
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.guides.remove(id);
  }

  @Post(':id/lessons')
  addLesson(@Param('id', ParseIntPipe) id: number, @Body() dto: LessonDto) {
    return this.guides.addLesson(id, dto);
  }

  @Put(':id/lessons/order')
  orderLessons(@Param('id', ParseIntPipe) id: number, @Body() dto: LessonOrderDto) {
    return this.guides.orderLessons(id, dto.ids);
  }

  @Get(':id/progress')
  progress(@Param('id', ParseIntPipe) id: number) {
    return this.guides.progress(id);
  }
}
