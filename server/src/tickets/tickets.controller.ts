import { Body, Controller, Get, Param, ParseIntPipe, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsBoolean, IsIn, IsInt, IsOptional, IsString, MaxLength, Min, MinLength } from 'class-validator';
import { JwtAuthGuard, type AuthenticatedRequest } from '../auth/guards/jwt-auth.guard.js';
import { Roles } from '../auth/roles.js';
import { DEPARTMENTS, TICKET_STATUSES, TicketsService, type Department, type TicketStatus } from './tickets.service.js';

/** Murojaat yozadigan hamma xodim rollari (planshet va o'quvchidan boshqa). */
const STAFF_ROLES = ['superadmin', 'manager', 'head_manager', 'accountant', 'chief_accountant', 'teacher', 'support_teacher', 'head_teacher',
  'examiner', 'author', 'hr', 'yurist', 'warehouse', 'branch', 'sales', 'project_manager'] as const;

class CreateTicketDto {
  @IsIn(DEPARTMENTS) department: Department;
  @IsString() @MinLength(3) @MaxLength(200) subject: string;
  @IsString() @MinLength(5, { message: 'Muammoni batafsilroq yozing.' }) @MaxLength(4000) text: string;
  /** Faqat Rahbariyat, HR va Yurist bo'limlarida; muallifni faqat superadmin ko'radi. */
  @IsOptional() @IsBoolean() anonymous?: boolean;
}
class PostDto { @IsString() @MinLength(1) @MaxLength(4000) text: string }
class AssignDto {
  @IsInt() @Min(1) assigneeId: number;
  @IsOptional() @IsString() @MaxLength(500) note?: string;
}
class StatusDto {
  @IsIn(TICKET_STATUSES) status: TicketStatus;
  @IsOptional() @IsString() @MaxLength(2000) resolution?: string;
}

@ApiTags('Tickets')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Roles(...STAFF_ROLES)
@Controller('tickets')
export class TicketsController {
  constructor(private readonly tickets: TicketsService) {}

  @Get()
  list(@Req() request: AuthenticatedRequest) { return this.tickets.list(request.user!); }

  @Get('staff')
  staff(@Req() request: AuthenticatedRequest) { return this.tickets.staff(request.user!); }

  @Post()
  create(@Body() dto: CreateTicketDto, @Req() request: AuthenticatedRequest) { return this.tickets.create(dto, request.user!); }

  @Post(':id/posts')
  post(@Param('id', ParseIntPipe) id: number, @Body() dto: PostDto, @Req() request: AuthenticatedRequest) {
    return this.tickets.post(id, dto.text, request.user!);
  }

  @Post(':id/assign')
  assign(@Param('id', ParseIntPipe) id: number, @Body() dto: AssignDto, @Req() request: AuthenticatedRequest) {
    return this.tickets.assign(id, dto.assigneeId, dto.note, request.user!);
  }

  @Post(':id/status')
  status(@Param('id', ParseIntPipe) id: number, @Body() dto: StatusDto, @Req() request: AuthenticatedRequest) {
    return this.tickets.setStatus(id, dto.status, dto.resolution, request.user!);
  }

  @Post(':id/seen')
  seen(@Param('id', ParseIntPipe) id: number, @Req() request: AuthenticatedRequest) { return this.tickets.seen(id, request.user!); }
}
