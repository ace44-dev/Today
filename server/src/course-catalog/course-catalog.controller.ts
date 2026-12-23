import { Body, Controller, Delete, Get, Param, ParseIntPipe, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard, type AuthenticatedRequest } from '../auth/guards/jwt-auth.guard.js';
import { Roles } from '../auth/roles.js';
import { CourseCatalogService, CreateCourseDto, UpdateCourseDto } from './course-catalog.service.js';

/** Qabul anketasidagi kurslar katalogi (saytdagi ommaviy `courses` dan alohida). */
@ApiTags('Course catalog')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('course-catalog')
export class CourseCatalogController {
  constructor(private readonly catalog: CourseCatalogService) {}

  @Get()
  @Roles('superadmin', 'manager', 'head_manager', 'accountant', 'chief_accountant', 'examiner', 'head_teacher')
  list(@Req() request: AuthenticatedRequest) {
    return this.catalog.list(request.user!.role === 'superadmin');
  }

  @Post()
  @Roles('superadmin')
  create(@Body() dto: CreateCourseDto) {
    return this.catalog.create(dto);
  }

  @Patch(':id')
  @Roles('superadmin')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateCourseDto) {
    return this.catalog.update(id, dto);
  }

  @Delete(':id')
  @Roles('superadmin')
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.catalog.remove(id);
  }
}
