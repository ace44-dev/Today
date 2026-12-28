import { Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import type { PortalBookDto } from './publisher.dto.js';

const COVER_COLORS = ['#315b52', '#bd623f', '#536b8c', '#b58a40', '#59734e', '#657997', '#8c5e61', '#63848a'];

/**
 * Nashriyot portali: kitoblar katalogi. Buyurtmalar (bf_print_orders) va hisob-kitob (bf_supplier_payments)
 * kitob oqimi moduli (bookflow) orqali yuradi.
 */
@Injectable()
export class PublisherService {
  constructor(private readonly dataSource: DataSource) {}

  // ---- Kitoblar (katalog; admin paneldagi "Kitoblar" bilan bitta jadval) ----

  private mapBook(row: {
    id: number;
    title: string;
    category: string;
    price: number | null;
    is_active: boolean;
    cover_text: string;
    cover_color: string;
    cover_image: string | null;
    cost_price: number | null;
  }) {
    return {
      id: String(row.id),
      title: row.title,
      category: row.category,
      price: row.price ?? 0,
      ...(row.cost_price !== null && row.cost_price !== undefined ? { costPrice: row.cost_price } : {}),
      active: row.is_active,
      cover: row.cover_text || row.title.toLocaleUpperCase('uz-UZ'),
      coverColor: row.cover_color || COVER_COLORS[row.id % COVER_COLORS.length],
      ...(row.cover_image ? { coverImage: row.cover_image } : {}),
    };
  }

  private readonly BOOK_SQL = `
    SELECT id, title, category, price::float8 AS price, is_active,
           cover_text, cover_color, cover_image, cost_price::float8 AS cost_price
    FROM books`;

  async books() {
    const rows = await this.dataSource.query(
      `${this.BOOK_SQL} ORDER BY id DESC`,
    );
    return rows.map((row: Parameters<PublisherService['mapBook']>[0]) => this.mapBook(row));
  }

  async createBook(dto: PortalBookDto) {
    const rows = await this.dataSource.query(
      `INSERT INTO books (title, category, price, is_active, cover_text, cover_color, cover_image, cost_price)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
      [
        dto.title.trim(),
        dto.category?.trim() ?? '',
        dto.price,
        dto.active ?? true,
        dto.cover?.trim() ?? '',
        dto.coverColor ?? '',
        dto.coverImage ?? null,
        dto.costPrice ?? null,
      ],
    );
    return this.findBook(rows[0].id);
  }

  async updateBook(id: number, dto: PortalBookDto) {
    const [current] = await this.dataSource.query(`SELECT id FROM books WHERE id = $1`, [id]);
    if (!current) throw new NotFoundException('Kitob topilmadi.');
    await this.dataSource.query(
      `UPDATE books
       SET title = $2, category = $3, price = $4, is_active = $5,
           cover_text = $6, cover_color = $7,
           cover_image = COALESCE($8, cover_image),
           cost_price = $9
       WHERE id = $1`,
      [
        id,
        dto.title.trim(),
        dto.category?.trim() ?? '',
        dto.price,
        dto.active ?? true,
        dto.cover?.trim() ?? '',
        dto.coverColor ?? '',
        dto.coverImage ?? null,
        dto.costPrice ?? null,
      ],
    );
    return this.findBook(id);
  }

  private async findBook(id: number) {
    const [row] = await this.dataSource.query(`${this.BOOK_SQL} WHERE id = $1`, [id]);
    if (!row) throw new NotFoundException('Kitob topilmadi.');
    return this.mapBook(row);
  }
}
