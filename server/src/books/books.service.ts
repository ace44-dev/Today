import { Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';

import { likeTerm, queryPaged, WhereBuilder, type PageParams } from '../common/pagination.js';
import { returnedRows } from '../common/returned-rows.js';
import { UploadsService } from '../uploads/uploads.service.js';
import { type CreateBookDto, type UpdateBookDto } from './dto/books.dto.js';

const BOOK_SELECT = `
  SELECT id, title, subject, grade, pages, description,
         price::float8 AS price, sale_price::float8 AS "salePrice", category,
         cover_image AS "coverImage", file_url AS "fileUrl",
         is_active AS "isActive", created_at AS "createdAt"
  FROM books`;

@Injectable()
export class BooksService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly uploads: UploadsService,
  ) {}

  // ---- Katalog ----

  listBooks(filters: { q?: string; category?: string; active?: boolean; paging?: PageParams | null } = {}) {
    const where = new WhereBuilder()
      .add((p) => `category = ${p}`, filters.category)
      .add((p) => `is_active = ${p}::boolean`, filters.active)
      .add(
        (p) => `(tt_fold(title) LIKE ${p} OR tt_fold(subject) LIKE ${p} OR tt_fold(grade) LIKE ${p})`,
        likeTerm(filters.q),
      );
    return queryPaged(this.dataSource, {
      select: BOOK_SELECT,
      countFrom: 'SELECT COUNT(*)::int AS n FROM books',
      where,
      orderBy: 'is_active DESC, title, id',
      paging: filters.paging ?? null,
    });
  }

  async createBook(dto: CreateBookDto) {
    const rows = await this.dataSource.query(
      `INSERT INTO books (title, subject, grade, pages, description, price, category, cover_image, file_url, sale_price)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING id`,
      [
        dto.title.trim(),
        dto.subject?.trim() ?? '',
        dto.grade?.trim() ?? '',
        dto.pages ?? null,
        dto.description?.trim() ?? '',
        dto.price ?? null,
        dto.category?.trim() ?? '',
        dto.coverImage || null,
        dto.fileUrl || null,
        dto.salePrice ?? null,
      ],
    );
    const [book] = await this.dataSource.query(`${BOOK_SELECT} WHERE id = $1`, [rows[0].id]);
    return book;
  }

  async updateBook(id: number, dto: UpdateBookDto) {
    const [current] = await this.dataSource.query(
      `SELECT * FROM books WHERE id = $1`,
      [id],
    );
    if (!current) throw new NotFoundException('Kitob topilmadi.');

    const updated = returnedRows<{ id: number }>(
      await this.dataSource.query(
        `UPDATE books
         SET title = $2, subject = $3, grade = $4, pages = $5,
             description = $6, is_active = $7, price = $8, category = $9,
             cover_image = $10, file_url = $11, sale_price = $12
         WHERE id = $1
         RETURNING id`,
        [
          id,
          dto.title?.trim() ?? current.title,
          dto.subject?.trim() ?? current.subject,
          dto.grade?.trim() ?? current.grade,
          dto.pages === undefined ? current.pages : dto.pages,
          dto.description?.trim() ?? current.description,
          dto.isActive ?? current.is_active,
          dto.price === undefined ? current.price : dto.price,
          dto.category?.trim() ?? current.category,
          dto.coverImage === undefined ? current.cover_image : dto.coverImage || null,
          dto.fileUrl === undefined ? current.file_url : dto.fileUrl || null,
          dto.salePrice === undefined ? current.sale_price : dto.salePrice,
        ],
      ),
    );
    if (!updated[0]) throw new NotFoundException('Kitob topilmadi.');
    const [book] = await this.dataSource.query(`${BOOK_SELECT} WHERE id = $1`, [id]);
    // Almashtirilgan yoki olib tashlangan fayl diskda qolib ketmasin.
    if (current.cover_image !== (book.coverImage ?? null)) await this.uploads.remove(current.cover_image);
    if (current.file_url !== (book.fileUrl ?? null)) await this.uploads.remove(current.file_url);
    return book;
  }
}
