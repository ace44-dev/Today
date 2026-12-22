import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseIntPipe, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { Roles } from '../auth/roles.js';
import { CreateExamSubjectDto, ExamSubjectsService, UpdateExamSubjectDto } from './exam-subjects.service.js';

/** Imtihon fanlari: ro'yxatni hamma imtihon rollari ko'radi, o'zgartirishni superadmin va savol tuzuvchi qiladi. */
@ApiTags('Exam subjects')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('exam-subjects')
export class ExamSubjectsController {
  constructor(private readonly subjects: ExamSubjectsService) {}

  @Get()
  @Roles('superadmin', 'author', 'examiner', 'hr')
  list() {
    return this.subjects.list(true);
  }

  @Post()
  @Roles('superadmin', 'author')
  create(@Body() dto: CreateExamSubjectDto) {
    return this.subjects.create(dto);
  }

  @Patch(':id')
  @Roles('superadmin', 'author')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateExamSubjectDto) {
    return this.subjects.update(id, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  @Roles('superadmin', 'author')
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.subjects.remove(id);
  }
}
