import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseIntPipe, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { Roles } from '../auth/roles.js';
import { CreatePsychQuestionDto, MovePsychQuestionDto, UpdatePsychQuestionDto } from './psych.dto.js';
import { PsychService } from './psych.service.js';

const ID = new ParseIntPipe();

@ApiTags('Psych questions')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('psych-questions')
export class PsychController {
  constructor(private readonly psych: PsychService) {}

  /** Planshet va imtihonchi: faol savollar (e'tibor belgilarisiz). */
  @Get()
  @Roles('superadmin', 'manager', 'head_manager', 'examiner', 'tablet', 'author', 'head_teacher')
  forStudent() {
    return this.psych.listForStudent();
  }

  @Get('admin')
  @Roles('superadmin', 'author')
  all() {
    return this.psych.listAll();
  }

  @Post()
  @Roles('superadmin', 'author')
  create(@Body() dto: CreatePsychQuestionDto) {
    return this.psych.create(dto);
  }

  @Patch(':id')
  @Roles('superadmin', 'author')
  update(@Param('id', ID) id: number, @Body() dto: UpdatePsychQuestionDto) {
    return this.psych.update(id, dto);
  }

  @Post(':id/move')
  @HttpCode(HttpStatus.OK)
  @Roles('superadmin', 'author')
  move(@Param('id', ID) id: number, @Body() dto: MovePsychQuestionDto) {
    return this.psych.move(id, dto.direction);
  }

  @Delete(':id')
  @Roles('superadmin', 'author')
  remove(@Param('id', ID) id: number) {
    return this.psych.remove(id);
  }
}
