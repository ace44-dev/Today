import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { UploadsService } from '../uploads/uploads.service.js';
import type { GuideDto } from './dto/guide.dto.js';
import { isAllowedVideoUrl } from './hr-guide-logic.js';

const ADMIN_COLUMNS = `
  g.id, g.title, g.description, g.body, g.video_url AS "videoUrl", g.file_url AS "fileUrl", g.audience,
  g.department_id AS "departmentId", d.name AS "departmentName", g.position_id AS "positionId", ps.name AS "positionName",
  g.test_paper_id AS "testPaperId", tp.title AS "testTitle", g.is_published AS "published", g.sort,
  g.updated_at AS "updatedAt",
  (SELECT count(*)::int FROM hr_guide_views v WHERE v.guide_id = g.id) AS "views"`;

const ADMIN_FROM = `
  FROM hr_guides g
  LEFT JOIN hr_departments d ON d.id = g.department_id
  LEFT JOIN hr_positions ps ON ps.id = g.position_id
  LEFT JOIN hr_test_papers tp ON tp.id = g.test_paper_id`;

const isOwnUpload = (url: string | null | undefined): url is string => Boolean(url && url.startsWith('/uploads/'));

/** Yo'riqnoma: HR video, matn, PDF va test qo'yadi; xodim Telegram Mini App'da o'ziga tegishlilarini istalgan vaqt ochadi. */
@Injectable()
export class HrGuidesService {
  constructor(private readonly dataSource: DataSource, private readonly uploads: UploadsService) {}

  list() {
    return this.dataSource.query(`SELECT ${ADMIN_COLUMNS} ${ADMIN_FROM} ORDER BY g.sort, g.id DESC`);
  }

  async get(id: number) {
    const [row] = await this.dataSource.query(`SELECT ${ADMIN_COLUMNS} ${ADMIN_FROM} WHERE g.id = $1`, [id]);
    if (!row) throw new NotFoundException('Yo‘riqnoma topilmadi');
    return row;
  }

  async create(dto: GuideDto, userId: number) {
    const values = await this.validate(dto);
    const [row] = await this.dataSource.query(
      `INSERT INTO hr_guides (title, description, body, video_url, file_url, audience, department_id, position_id, test_paper_id, is_published, sort, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING id`,
      [...values, userId],
    );
    return this.get(row.id);
  }

  async update(id: number, dto: GuideDto) {
    const before = await this.get(id);
    const values = await this.validate(dto);
    await this.dataSource.query(
      `UPDATE hr_guides SET title = $2, description = $3, body = $4, video_url = $5, file_url = $6, audience = $7,
              department_id = $8, position_id = $9, test_paper_id = $10, is_published = $11, sort = $12, updated_at = now()
        WHERE id = $1`,
      [id, ...values],
    );
    // Almashtirilgan o'zimizdagi fayllar diskdan o'chiriladi.
    if (isOwnUpload(before.videoUrl) && before.videoUrl !== values[3]) await this.uploads.remove(before.videoUrl);
    if (isOwnUpload(before.fileUrl) && before.fileUrl !== values[4]) await this.uploads.remove(before.fileUrl);
    return this.get(id);
  }

  async remove(id: number) {
    const before = await this.get(id);
    await this.dataSource.query(`DELETE FROM hr_guides WHERE id = $1`, [id]);
    if (isOwnUpload(before.videoUrl)) await this.uploads.remove(before.videoUrl);
    if (isOwnUpload(before.fileUrl)) await this.uploads.remove(before.fileUrl);
    return { ok: true };
  }

  /** Kim ochgan: HR ko'radi. */
  async viewers(id: number) {
    await this.get(id);
    return this.dataSource.query(
      `SELECT e.id, concat_ws(' ', e.last_name, e.first_name) AS "fullName", e.status, f.name AS "filialName",
              v.first_viewed_at AS "firstViewedAt", v.last_viewed_at AS "lastViewedAt"
         FROM hr_guide_views v JOIN employees e ON e.id = v.employee_id LEFT JOIN filials f ON f.id = e.filial_id
        WHERE v.guide_id = $1 ORDER BY v.last_viewed_at DESC`,
      [id],
    );
  }

  /** Xodimga ko'rinadigan, nashr qilingan yo'riqnomalar. Test faqat xodim uni mashq qila olsa ko'rsatiladi. */
  async forEmployee(employeeId: number) {
    return this.dataSource.query(
      `SELECT g.id, g.title, g.description, g.body, g.video_url AS "videoUrl", g.file_url AS "fileUrl", g.audience,
              CASE WHEN tp.id IS NOT NULL THEN tp.id END AS "testPaperId", tp.title AS "testTitle",
              v.first_viewed_at IS NOT NULL AS "viewed", g.updated_at AS "updatedAt"
         FROM employees e
         JOIN hr_guides g ON g.is_published
          AND e.status <> 'dismissed'
          AND (g.audience = 'all' OR (g.audience = 'probation' AND e.status = 'probation') OR (g.audience = 'active' AND e.status IN ('active', 'leave')))
          AND (g.department_id IS NULL OR g.department_id = e.department_id)
          AND (g.position_id IS NULL OR g.position_id = e.position_id)
         LEFT JOIN hr_test_papers tp ON tp.id = g.test_paper_id AND tp.status = 'published'
          AND tp.department_id = e.department_id AND (tp.position_id IS NULL OR tp.position_id = e.position_id)
         LEFT JOIN hr_guide_views v ON v.guide_id = g.id AND v.employee_id = e.id
        WHERE e.id = $1
        ORDER BY (v.first_viewed_at IS NULL) DESC, g.sort, g.id DESC`,
      [employeeId],
    );
  }

  async markViewed(employeeId: number, guideId: number) {
    const visible = (await this.forEmployee(employeeId) as { id: number }[]).some((guide) => guide.id === guideId);
    if (!visible) throw new NotFoundException('Yo‘riqnoma topilmadi');
    await this.dataSource.query(
      `INSERT INTO hr_guide_views (guide_id, employee_id) VALUES ($1, $2)
       ON CONFLICT (guide_id, employee_id) DO UPDATE SET last_viewed_at = now()`,
      [guideId, employeeId],
    );
    return { ok: true };
  }

  /** Tekshiradi va INSERT/UPDATE uchun qiymatlar tartibini qaytaradi. */
  private async validate(dto: GuideDto): Promise<unknown[]> {
    const videoUrl = dto.videoUrl?.trim() || null;
    const fileUrl = dto.fileUrl?.trim() || null;
    const body = dto.body?.trim() || null;
    const testPaperId = dto.testPaperId ?? null;
    if (!videoUrl && !fileUrl && !body && !testPaperId) {
      throw new BadRequestException('Video, matn, PDF yoki testdan kamida bittasini qöşing.');
    }
    if (videoUrl && !isAllowedVideoUrl(videoUrl)) throw new BadRequestException('Video havolasi https:// bilan boshlansin (masalan YouTube) yoki faylni yuklang.');
    if (fileUrl && !/^\/uploads\/[A-Za-z0-9._-]+\.pdf$/.test(fileUrl)) throw new BadRequestException('Faqat yuklangan PDF fayl qöşiladi.');
    const departmentId = dto.departmentId ?? null;
    const positionId = dto.positionId ?? null;
    if (departmentId) {
      const [found] = await this.dataSource.query(`SELECT 1 FROM hr_departments WHERE id = $1`, [departmentId]);
      if (!found) throw new BadRequestException('Bölim topilmadi');
    }
    if (positionId) {
      const [found] = await this.dataSource.query(`SELECT department_id AS "departmentId" FROM hr_positions WHERE id = $1`, [positionId]);
      if (!found) throw new BadRequestException('Lavozim topilmadi');
      if (departmentId && found.departmentId !== departmentId) throw new BadRequestException('Lavozim tanlangan bölimga tegişli emas');
    }
    if (testPaperId) {
      const [found] = await this.dataSource.query(`SELECT 1 FROM hr_test_papers WHERE id = $1`, [testPaperId]);
      if (!found) throw new BadRequestException('Test topilmadi');
    }
    return [
      dto.title.trim(), dto.description?.trim() || null, body, videoUrl, fileUrl, dto.audience,
      departmentId, positionId, testPaperId, dto.published, dto.sort ?? 0,
    ];
  }
}
