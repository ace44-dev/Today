
import type { FilialScope } from '../filials/filial-scope.js';
import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import { likeTerm, queryPaged, WhereBuilder, type PageParams } from '../common/pagination.js';
import { returnedRows } from '../common/returned-rows.js';
import { createLeadFromApplication } from '../sales/sales.service.js';
import { CreateApplicationDto } from './dto/create-application.dto.js';

@Injectable()
export class ApplicationsService {
  constructor(private readonly dataSource: DataSource) {}

  async findAll(filters: { q?: string; status?: string; type?: string; paging?: PageParams | null } = {}, scope: FilialScope) {
    // Biriktirilmagan (filial_id NULL) arizalar hamma filial menejeriga ko'rinadi: kim birinchi olsa, o'sha filialga biriktiradi.
    const where = new WhereBuilder()
      .add((p) => `(a.filial_id IS NULL OR a.filial_id = ANY(${p}::int[]))`, scope.ids)
      .add((p) => `a.status = ${p}`, filters.status)
      .add((p) => `a.type = ${p}`, filters.type)
      .add(
        (p) => `(tt_fold(a.full_name) LIKE ${p} OR a.phone LIKE ${p} OR tt_fold(c.title) LIKE ${p})`,
        likeTerm(filters.q),
      );
    return queryPaged(this.dataSource, {
      select: `SELECT a.id, a.full_name AS "fullName", a.phone, a.type, a.status,
              a.message, a.created_at AS "createdAt", c.id AS "courseId",
              c.title AS "courseTitle", a.filial_id AS "filialId"
       FROM applications a
       INNER JOIN courses c ON c.id = a.course_id`,
      countFrom: `SELECT COUNT(*)::int AS n FROM applications a
       INNER JOIN courses c ON c.id = a.course_id`,
      where,
      orderBy: 'a.created_at DESC, a.id DESC',
      paging: filters.paging ?? null,
      legacyLimit: 1000,
    });
  }

  async getStats(scope: FilialScope) {
    const [stats] = await this.dataSource.query(
      `SELECT COUNT(*)::int AS total,
              COUNT(*) FILTER (WHERE status = 'new')::int AS "new",
              COUNT(*) FILTER (WHERE status = 'contacted')::int AS contacted,
              COUNT(*) FILTER (WHERE status = 'accepted')::int AS accepted,
              COUNT(*) FILTER (WHERE status = 'rejected')::int AS rejected
       FROM applications WHERE filial_id IS NULL OR filial_id = ANY($1::int[])`,
      [scope.ids],
    );
    return stats;
  }

  async updateStatus(id: number, status: string) {
    const rows = returnedRows<Record<string, unknown>>(await this.dataSource.query(
      `UPDATE applications SET status = $2
       WHERE id = $1
       RETURNING id, full_name AS "fullName", phone, status,
                 created_at AS "createdAt"`,
      [id, status],
    ));
    if (!rows[0]) throw new NotFoundException('Ariza topilmadi.');
    return rows[0];
  }

  /** Arizani filialga biriktiradi (faqat o'z filialiga; superadmin istalganiga). */
  async assignFilial(id: number, filialId: number, scope: FilialScope) {
    if (!scope.ids.includes(filialId)) throw new ForbiddenException('Arizani faqat o\'z filialingizga biriktira olasiz.');
    const rows = returnedRows<Record<string, unknown>>(await this.dataSource.query(
      `UPDATE applications SET filial_id = $2 WHERE id = $1 RETURNING id, filial_id AS "filialId"`,
      [id, filialId],
    ));
    if (!rows[0]) throw new NotFoundException('Ariza topilmadi.');
    return rows[0];
  }

  async create(dto: CreateApplicationDto) {
    const courses = await this.dataSource.query(
      `SELECT id, title
       FROM courses
       WHERE lower(trim(title)) = lower(trim($1)) AND is_active = true
       LIMIT 1`,
      [dto.course],
    );

    if (courses.length === 0) {
      throw new NotFoundException(
        'Tanlangan kurs topilmadi. Kurslar jadvalini tekşiring.',
      );
    }

    // Bir xil raqamdan shu kursga 10 daqiqa ichida takroriy ariza kelsa, yangisini saqlamaymiz.
    const duplicate = await this.dataSource.query(
      `SELECT id FROM applications
       WHERE course_id = $1 AND phone = $2
         AND created_at > now() - interval '10 minutes'
       LIMIT 1`,
      [courses[0].id, dto.phone.trim()],
    );
    if (duplicate.length > 0) {
      return { message: 'Arizangiz muvaffaqiyatli qabul qilindi.' };
    }

    const result = await this.dataSource.query(
      `INSERT INTO applications
        (course_id, full_name, phone, type, status, message)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, full_name, phone, status, created_at`,
      [
        courses[0].id,
        dto.fullName.trim(),
        dto.phone.trim(),
        'course',
        'new',
        dto.message?.trim() || null,
      ],
    );

    // Ariza sotuv bo'limida lead bo'ladi; xato arizani saqlashga xalaqit bermaydi.
    await createLeadFromApplication(this.dataSource, { fullName: dto.fullName.trim(), phone: dto.phone.trim(), course: courses[0].title }).catch(() => undefined);

    return {
      message: 'Arizangiz muvaffaqiyatli qabul qilindi.',
      application: result[0],
    };
  }
}
