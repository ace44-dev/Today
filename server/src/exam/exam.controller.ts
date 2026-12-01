import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { Roles } from '../auth/roles.js';
import {
  CreateExamQuestionDto,
  UpdateExamQuestionDto,
} from './dto/exam.dto.js';
import { ExamService } from './exam.service.js';

@ApiTags('Exam')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('exam')
export class ExamController {
  constructor(private readonly examService: ExamService) {}

  @Get('subjects')
  @Roles('admin', 'examiner')
  subjects() {
    return this.examService.subjects();
  }

  /** Examiner uchun tayyor test (30 savol). */
  @Get('tests/:subject')
  @Roles('admin', 'examiner')
  buildTest(@Param('subject') subject: string) {
    return this.examService.buildTest(subject);
  }

  @Get('questions')
  @Roles('admin')
  listQuestions(
    @Query('subject') subject?: string,
    @Query('level') level?: string,
  ) {
    const parsed = level ? Number(level) : undefined;
    return this.examService.listQuestions(
      subject,
      parsed && [1, 2, 3].includes(parsed) ? parsed : undefined,
    );
  }

  @Post('questions')
  @Roles('admin')
  createQuestion(@Body() dto: CreateExamQuestionDto) {
    return this.examService.createQuestion(dto);
  }

  @Patch('questions/:id')
  @Roles('admin')
  updateQuestion(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateExamQuestionDto,
  ) {
    return this.examService.updateQuestion(id, dto);
  }
}
