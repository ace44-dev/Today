import { Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { returnedRows } from '../common/returned-rows.js';
import { UploadsService } from '../uploads/uploads.service.js';
import type { CreateGalleryItemDto, CreateSiteTeacherDto, UpdateGalleryItemDto, UpdateSiteInfoDto, UpdateSiteTeacherDto } from './site.dto.js';

const SITE_INFO_KEYS = ['phone', 'address', 'instagram', 'telegram', 'mapLink', 'logoUrl'] as const;
const TEACHER_SELECT = `
  SELECT id, name, subject, experience, tag, image_url AS "imageUrl",
         sort_order AS "sortOrder", is_active AS "isActive"
  FROM site_teachers`;

@Injectable()
export class SiteService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly uploads: UploadsService,
  ) {}

  // ---- Aloqa ma'lumotlari (settings jadvali, `site.` prefiksi) ----

  async getInfo(): Promise<Record<(typeof SITE_INFO_KEYS)[number], string | null>> {
    const rows: { key: string; value: string }[] = await this.dataSource.query(
      `SELECT key, value FROM settings WHERE key LIKE 'site.%'`,
    );
    const stored = Object.fromEntries(rows.map((row) => [row.key.slice(5), row.value]));
    // null — qiymat kiritilmagan: sayt o'zining standart ma'lumotini ko'rsatadi.
    return Object.fromEntries(SITE_INFO_KEYS.map((key) => [key, stored[key] || null])) as never;
  }

  async updateInfo(dto: UpdateSiteInfoDto) {
    const before = await this.getInfo();
    for (const key of SITE_INFO_KEYS) {
      const value = dto[key];
      if (value === undefined) continue;
      await this.dataSource.query(
        `INSERT INTO settings (key, value) VALUES ($1, $2)
         ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
        [`site.${key}`, value.trim()],
      );
    }
    const after = await this.getInfo();
    if (before.logoUrl !== after.logoUrl) await this.uploads.remove(before.logoUrl);
    return after;
  }

  // ---- Galereya ----

  listGallery() {
    return this.dataSource.query(
      `SELECT id, image_url AS "imageUrl", caption, sort_order AS "sortOrder" FROM site_gallery ORDER BY sort_order, id`,
    );
  }

  async addGalleryItem(dto: CreateGalleryItemDto) {
    const [item] = await this.dataSource.query(
      `INSERT INTO site_gallery (image_url, caption, sort_order)
       VALUES ($1, $2, (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM site_gallery))
       RETURNING id, image_url AS "imageUrl", caption, sort_order AS "sortOrder"`,
      [dto.imageUrl, dto.caption?.trim() ?? ''],
    );
    return item;
  }

  async updateGalleryItem(id: number, dto: UpdateGalleryItemDto) {
    const rows = returnedRows<{ id: number }>(
      await this.dataSource.query(
        `UPDATE site_gallery SET caption = COALESCE($2, caption), sort_order = COALESCE($3, sort_order)
         WHERE id = $1 RETURNING id`,
        [id, dto.caption?.trim() ?? null, dto.sortOrder ?? null],
      ),
    );
    if (!rows.length) throw new NotFoundException('Rasm topilmadi.');
    return (await this.listGallery()).find((item: { id: number }) => item.id === id);
  }

  async removeGalleryItem(id: number) {
    const rows = returnedRows<{ image_url: string }>(
      await this.dataSource.query(`DELETE FROM site_gallery WHERE id = $1 RETURNING image_url`, [id]),
    );
    if (!rows.length) throw new NotFoundException('Rasm topilmadi.');
    await this.uploads.remove(rows[0].image_url);
    return { deleted: true };
  }

  // ---- O'qituvchilar ----

  listTeachers(publicOnly: boolean) {
    return this.dataSource.query(
      `${TEACHER_SELECT} ${publicOnly ? 'WHERE is_active = true' : ''} ORDER BY sort_order, id`,
    );
  }

  async createTeacher(dto: CreateSiteTeacherDto) {
    const [{ next }] = await this.dataSource.query(`SELECT COALESCE(MAX(sort_order), 0) + 1 AS next FROM site_teachers`);
    const rows = await this.dataSource.query(
      `INSERT INTO site_teachers (name, subject, experience, tag, image_url, sort_order)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
      [dto.name.trim(), dto.subject?.trim() ?? '', dto.experience?.trim() ?? '', dto.tag?.trim() ?? '', dto.imageUrl || null, dto.sortOrder ?? next],
    );
    const [teacher] = await this.dataSource.query(`${TEACHER_SELECT} WHERE id = $1`, [rows[0].id]);
    return teacher;
  }

  async updateTeacher(id: number, dto: UpdateSiteTeacherDto) {
    const [current] = await this.dataSource.query(`SELECT * FROM site_teachers WHERE id = $1`, [id]);
    if (!current) throw new NotFoundException('O‘qituvchi topilmadi.');
    const imageUrl = dto.imageUrl === undefined ? current.image_url : dto.imageUrl || null;
    await this.dataSource.query(
      `UPDATE site_teachers SET name = $2, subject = $3, experience = $4, tag = $5,
              image_url = $6, sort_order = $7, is_active = $8 WHERE id = $1`,
      [
        id,
        dto.name?.trim() ?? current.name,
        dto.subject?.trim() ?? current.subject,
        dto.experience?.trim() ?? current.experience,
        dto.tag?.trim() ?? current.tag,
        imageUrl,
        dto.sortOrder ?? current.sort_order,
        dto.isActive ?? current.is_active,
      ],
    );
    if (imageUrl !== current.image_url) await this.uploads.remove(current.image_url);
    const [teacher] = await this.dataSource.query(`${TEACHER_SELECT} WHERE id = $1`, [id]);
    return teacher;
  }

  async removeTeacher(id: number) {
    const rows = returnedRows<{ image_url: string | null }>(
      await this.dataSource.query(`DELETE FROM site_teachers WHERE id = $1 RETURNING image_url`, [id]),
    );
    if (!rows.length) throw new NotFoundException('O‘qituvchi topilmadi.');
    await this.uploads.remove(rows[0].image_url);
    return { deleted: true };
  }
}
