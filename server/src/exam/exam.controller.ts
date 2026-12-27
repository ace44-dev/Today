import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Put,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { Roles } from '../auth/roles.js';
import { parsePage } from '../common/pagination.js';
import {
  CreateExamQuestionDto,
  UpdateExamQuestionDto,
} from './dto/exam.dto.js';
import { ExamService } from './exam.service.js';

const QUESTION_MANAGERS = ['superadmin', 'author'] as const;

@ApiTags('Exam')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('exam')
export class ExamController {
  constructor(private readonly examService: ExamService) {}

  @Get('subjects')
  @Roles('superadmin', 'examiner', ...QUESTION_MANAGERS)
  subjects() {
    return this.examService.subjects();
  }

  @Put('subjects/:subject/sizes')
  @Roles(...QUESTION_MANAGERS)
  setSizes(@Param('subject') subject: string, @Body() body: { sizes?: unknown }) {
    return this.examService.setSizes(subject, body?.sizes);
  }

  @Get('questions')
  @Roles(...QUESTION_MANAGERS)
  listQuestions(
    @Query('subject') subject?: string,
    @Query('level') level?: string,
    @Query('q') q?: string,
    @Query('active') active?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    const parsed = level ? Number(level) : undefined;
    return this.examService.listQuestions(
      subject,
      parsed && [1, 2, 3, 4].includes(parsed) ? parsed : undefined,
      {
        q,
        active: active === 'true' ? true : active === 'false' ? false : undefined,
        paging: parsePage(page, pageSize),
      },
    );
  }

  @Post('questions')
  @Roles(...QUESTION_MANAGERS)
  createQuestion(@Body() dto: CreateExamQuestionDto) {
    return this.examService.createQuestion(dto);
  }

  @Patch('questions/:id')
  @Roles(...QUESTION_MANAGERS)
  updateQuestion(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateExamQuestionDto,
  ) {
    return this.examService.updateQuestion(id, dto);
  }

  @Delete('questions/:id')
  @Roles(...QUESTION_MANAGERS)
  deleteQuestion(@Param('id', ParseIntPipe) id: number) {
    return this.examService.deleteQuestion(id);
  }

  /** Fayldan savol import: matn (.txt), .json yoki .csv (2 MB gacha). `subject` va `level` — fayl o'zida bermagan qiymatlar uchun. */
  @Post('questions/import')
  @Roles(...QUESTION_MANAGERS)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 10 * 1024 * 1024 } }))
  importQuestions(
    @UploadedFile() file?: { originalname: string; buffer: Buffer },
    @Query('subject') subject?: string,
    @Query('level') level?: string,
  ) {
    if (!file?.buffer?.length) throw new BadRequestException('Fayl yuborilmadi.');
    const levelNumber = level ? Number(level) : undefined;
    if (levelNumber !== undefined && !(Number.isInteger(levelNumber) && levelNumber >= 1 && levelNumber <= 3)) {
      throw new BadRequestException('Bosqich 1–3 bölişi kerak.');
    }
    return this.examService.importQuestions(file.originalname, file.buffer, { subject: subject?.trim() || undefined, level: levelNumber });
  }
}
