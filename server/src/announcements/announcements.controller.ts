import { Body, Controller, Delete, Get, Param, ParseIntPipe, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ArrayMaxSize, IsArray, IsIn, IsInt, IsOptional, IsString, MaxLength, Min, MinLength } from 'class-validator';
import type { Request } from 'express';
import { JwtAuthGuard, type AuthenticatedRequest } from '../auth/guards/jwt-auth.guard.js';
import { Roles } from '../auth/roles.js';
import { StudentAuthGuard, type StudentRequestUser } from '../student/student-auth.guard.js';
import { AUDIENCES, AUTHOR_ROLES, KINDS, TARGET_ROLES, type Audience, type Kind } from './announcements-logic.js';
import { AnnouncementsService } from './announcements.service.js';

class CreateAnnouncementDto {
  @IsString() @MinLength(3, { message: 'Sarlavha juda qisqa.' }) @MaxLength(160) title: string;
  @IsString() @MinLength(5, { message: 'E’lon matnini yozing.' }) @MaxLength(4000) body: string;
  @IsIn(AUDIENCES) audience: Audience;
  @IsOptional() @IsInt() @Min(1) filialId?: number | null;
  @IsOptional() @IsArray() @ArrayMaxSize(20) @IsString({ each: true }) roles?: string[] | null;
  @IsOptional() @IsIn(KINDS) kind?: Kind | null;
  @IsOptional() @IsString() @MaxLength(10) eventDate?: string | null;
  @IsOptional() @IsString() @MaxLength(5) eventTime?: string | null;
  @IsOptional() @IsString() @MaxLength(160) place?: string | null;
  @IsOptional() @IsArray() @ArrayMaxSize(50) @IsInt({ each: true }) groupIds?: number[] | null;
}

@ApiTags('Announcements')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Roles(...TARGET_ROLES)
@Controller('announcements')
export class AnnouncementsController {
  constructor(private readonly announcements: AnnouncementsService) {}

  @Get()
  list(@Req() request: AuthenticatedRequest) { return this.announcements.list(request.user!); }

  @Get('unread')
  unread(@Req() request: AuthenticatedRequest) { return this.announcements.unread(request.user!); }

  @Post('read-all')
  readAll(@Req() request: AuthenticatedRequest) { return this.announcements.readAll(request.user!); }

  @Post()
  @Roles(...AUTHOR_ROLES)
  create(@Body() dto: CreateAnnouncementDto, @Req() request: AuthenticatedRequest) { return this.announcements.create(request.user!, dto); }

  @Delete(':id')
  @Roles(...AUTHOR_ROLES)
  remove(@Param('id', ParseIntPipe) id: number, @Req() request: AuthenticatedRequest) { return this.announcements.remove(request.user!, id); }
}

@ApiTags('Student')
@Controller('student/announcements')
export class StudentAnnouncementsController {
  constructor(private readonly announcements: AnnouncementsService) {}

  @Get()
  @UseGuards(StudentAuthGuard)
  list(@Req() request: Request & { user?: StudentRequestUser }) { return this.announcements.forStudent(request.user!.sub); }
}
