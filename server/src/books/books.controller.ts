import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { Roles } from '../auth/roles.js';
import { parsePage } from '../common/pagination.js';
import { BooksService } from './books.service.js';
import { CreateBookDto, UpdateBookDto } from './dto/books.dto.js';

@ApiTags('Books')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller()
export class BooksController {
  constructor(private readonly booksService: BooksService) {}

  // ---- Katalog ----

  @Get('books')
  @Roles('superadmin', 'manager', 'head_manager', 'publisher', 'warehouse', 'branch')
  listBooks(
    @Query('q') q?: string,
    @Query('category') category?: string,
    @Query('active') active?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    return this.booksService.listBooks({
      q,
      category,
      active: active === 'true' ? true : active === 'false' ? false : undefined,
      paging: parsePage(page, pageSize),
    });
  }

  @Post('books')
  @Roles('superadmin', 'manager', 'head_manager')
  createBook(@Body() dto: CreateBookDto) {
    return this.booksService.createBook(dto);
  }

  @Patch('books/:id')
  @Roles('superadmin', 'manager', 'head_manager')
  updateBook(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateBookDto) {
    return this.booksService.updateBook(id, dto);
  }
}
