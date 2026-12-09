import { Injectable, NotFoundException } from '@nestjs/common';
import { Type } from 'class-transformer';
import { IsBoolean, IsInt, IsNotEmpty, IsOptional, IsString, Max, MaxLength, Min, ValidateIf } from 'class-validator';
import { DataSource } from 'typeorm';
import { IsUploadPath } from '../uploads/upload-path.js';
import { UploadsService } from '../uploads/uploads.service.js';

export class CreateShopItemDto {
  @IsString() @IsNotEmpty() @MaxLength(120) title!: string;
  @IsOptional() @IsString() @MaxLength(500) description?: string;
  @Type(() => Number) @IsInt() @Min(1) @Max(1_000_000) costCoins!: number;
  @IsOptional() @IsString() @MaxLength(60) category?: string;
  /** null yoki berilmasa — cheklanmagan */
  @IsOptional() @ValidateIf((_, value) => value !== null) @Type(() => Number) @IsInt() @Min(0) @Max(100_000) stock?: number | null;
  @IsUploadPath() imageUrl?: string;
  @IsOptional() @IsBoolean() isActive?: boolean;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(100_000) sortOrder?: number;
}

export class UpdateShopItemDto {
  @IsOptional() @IsString() @IsNotEmpty() @MaxLength(120) title?: string;
  @IsOptional() @IsString() @MaxLength(500) description?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(1_000_000) costCoins?: number;
  @IsOptional() @IsString() @MaxLength(60) category?: string;
  @IsOptional() @ValidateIf((_, value) => value !== null) @Type(() => Number) @IsInt() @Min(0) @Max(100_000) stock?: number | null;
  @IsUploadPath() imageUrl?: string;
  @IsOptional() @IsBoolean() isActive?: boolean;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(100_000) sortOrder?: number;
}

const COLUMNS = `i.id, i.title, i.description, i.cost_coins AS "costCoins", i.image_url AS "imageUrl", i.category,
                 i.stock, i.is_active AS "isActive", i.sort_order AS "sortOrder"`;
const PURCHASES = `(SELECT count(*)::int FROM purchases p WHERE p.item_id = i.id) AS "purchaseCount"`;

@Injectable()
export class ShopService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly uploads: UploadsService,
  ) {}

  list() {
    return this.dataSource.query(
      `SELECT ${COLUMNS}, ${PURCHASES} FROM shop_items i ORDER BY i.is_active DESC, i.sort_order, i.id`,
    );
  }

  async create(dto: CreateShopItemDto) {
    const [row] = await this.dataSource.query(
      `INSERT INTO shop_items (title, description, cost_coins, category, stock, image_url, is_active, sort_order)
       VALUES ($1, $2, $3, $4, $5, $6, $7, COALESCE($8::int, (SELECT COALESCE(max(sort_order), 0) + 1 FROM shop_items)))
       RETURNING id`,
      [dto.title.trim(), (dto.description ?? '').trim(), dto.costCoins, (dto.category ?? '').trim(), dto.stock ?? null, dto.imageUrl || null, dto.isActive ?? true, dto.sortOrder ?? null],
    );
    return this.get(row.id);
  }

  async update(id: number, dto: UpdateShopItemDto) {
    const [current] = await this.dataSource.query(`SELECT image_url FROM shop_items WHERE id = $1`, [id]);
    if (!current) throw new NotFoundException('Sovg‘a topilmadi.');

    const sets: string[] = [];
    const values: unknown[] = [];
    const add = (column: string, value: unknown) => {
      values.push(value);
      sets.push(`${column} = $${values.length}`);
    };
    if (dto.title !== undefined) add('title', dto.title.trim());
    if (dto.description !== undefined) add('description', dto.description.trim());
    if (dto.costCoins !== undefined) add('cost_coins', dto.costCoins);
    if (dto.category !== undefined) add('category', dto.category.trim());
    if (dto.stock !== undefined) add('stock', dto.stock);
    if (dto.imageUrl !== undefined) add('image_url', dto.imageUrl || null);
    if (dto.isActive !== undefined) add('is_active', dto.isActive);
    if (dto.sortOrder !== undefined) add('sort_order', dto.sortOrder);
    if (sets.length) {
      values.push(id);
      await this.dataSource.query(`UPDATE shop_items SET ${sets.join(', ')} WHERE id = $${values.length}`, values);
    }
    if (dto.imageUrl !== undefined && (dto.imageUrl || null) !== current.image_url) await this.uploads.remove(current.image_url);
    return this.get(id);
  }

  /** Xarid qilingan sovg'a o'chirilmaydi (tarix saqlansin): faqat yashiriladi. */
  async remove(id: number) {
    const [row] = await this.dataSource.query(
      `SELECT image_url, (SELECT count(*)::int FROM purchases WHERE item_id = $1) AS purchases FROM shop_items WHERE id = $1`,
      [id],
    );
    if (!row) throw new NotFoundException('Sovg‘a topilmadi.');
    if (row.purchases > 0) {
      await this.dataSource.query(`UPDATE shop_items SET is_active = false WHERE id = $1`, [id]);
      return { removed: false, archived: true };
    }
    await this.dataSource.query(`DELETE FROM shop_items WHERE id = $1`, [id]);
    await this.uploads.remove(row.image_url);
    return { removed: true, archived: false };
  }

  private async get(id: number) {
    const [item] = await this.dataSource.query(`SELECT ${COLUMNS}, ${PURCHASES} FROM shop_items i WHERE i.id = $1`, [id]);
    return item;
  }
}
