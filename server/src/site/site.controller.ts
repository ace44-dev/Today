import { Body, Controller, Delete, Get, Param, ParseIntPipe, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { CreateGalleryItemDto, UpdateGalleryItemDto, CreateSiteTeacherDto, UpdateSiteInfoDto, UpdateSiteTeacherDto } from './site.dto.js';
import { SiteService } from './site.service.js';

@ApiTags('Site')
@Controller('site')
export class SiteController {
  constructor(private readonly site: SiteService) {}

  // Ochiq: asosiy sayt shu yerdan o'qiydi.
  @Get('teachers')
  publicTeachers() {
    return this.site.listTeachers(true);
  }

  @Get('info')
  info() {
    return this.site.getInfo();
  }

  @Get('gallery')
  gallery() {
    return this.site.listGallery();
  }

  // Faqat superadmin.
  @Post('gallery')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  addGallery(@Body() dto: CreateGalleryItemDto) {
    return this.site.addGalleryItem(dto);
  }

  @Patch('gallery/:id')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  updateGallery(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateGalleryItemDto) {
    return this.site.updateGalleryItem(id, dto);
  }

  @Delete('gallery/:id')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  removeGallery(@Param('id', ParseIntPipe) id: number) {
    return this.site.removeGalleryItem(id);
  }

  @Get('admin/teachers')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  adminTeachers() {
    return this.site.listTeachers(false);
  }

  @Post('teachers')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  createTeacher(@Body() dto: CreateSiteTeacherDto) {
    return this.site.createTeacher(dto);
  }

  @Patch('teachers/:id')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  updateTeacher(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateSiteTeacherDto) {
    return this.site.updateTeacher(id, dto);
  }

  @Delete('teachers/:id')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  removeTeacher(@Param('id', ParseIntPipe) id: number) {
    return this.site.removeTeacher(id);
  }

  @Patch('info')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  updateInfo(@Body() dto: UpdateSiteInfoDto) {
    return this.site.updateInfo(dto);
  }
}
