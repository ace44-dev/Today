import { ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { HrNotifyService } from '../hr/hr-notify.service.js';
import { PushService } from '../push/push.service.js';
import { canDelete, resolveTarget, type Audience } from './announcements-logic.js';

type Actor = { sub: number; role: string };

const SELECT = `
  SELECT a.id, a.title, a.body, a.audience, a.roles, a.filial_id AS "filialId", f.name AS "filialName",
         a.created_by AS "createdBy", u.full_name AS "authorName", u.role AS "authorRole", a.created_at AS "createdAt",
         (SELECT COUNT(*)::int FROM announcement_reads r WHERE r.announcement_id = a.id) AS "readCount",
         EXISTS (SELECT 1 FROM announcement_reads r WHERE r.announcement_id = a.id AND r.user_id = $1) AS "read"
  FROM announcements a
  LEFT JOIN users u ON u.id = a.created_by
  LEFT JOIN filials f ON f.id = a.filial_id`;

/** Xodim ko'radigan e'lonlar: rahbariyat (e'lon yozuvchilar) — hammasi; boshqalar — o'z filiali/umumiy va roli mos keladiganlari. */
const VISIBLE = `a.deleted_at IS NULL AND (
  $2::text IN ('superadmin', 'head_manager', 'hr') OR a.created_by = $1
  OR (a.audience IN ('staff', 'all') AND (a.filial_id IS NULL OR a.filial_id = $3::int) AND (a.roles IS NULL OR $2::text = ANY(a.roles))))`;

function escapeHtml(value: string) {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

@Injectable()
export class AnnouncementsService {
  private readonly logger = new Logger(AnnouncementsService.name);

  constructor(private readonly dataSource: DataSource, private readonly hrNotify: HrNotifyService, private readonly push: PushService) {}

  private async me(userId: number) {
    const [user] = await this.dataSource.query(`SELECT id, role, filial_id AS "filialId" FROM users WHERE id = $1 AND is_active`, [userId]);
    if (!user) throw new ForbiddenException();
    return user as { id: number; role: string; filialId: number | null };
  }

  async list(actor: Actor) {
    const me = await this.me(actor.sub);
    const rows = await this.dataSource.query(`${SELECT} WHERE ${VISIBLE} ORDER BY a.created_at DESC, a.id DESC LIMIT 60`, [me.id, me.role, me.filialId]);
    return rows.map((row: { createdBy: number | null }) => ({ ...row, canDelete: canDelete(me, row) }));
  }

  async unread(actor: Actor) {
    const me = await this.me(actor.sub);
    const [row] = await this.dataSource.query(
      `SELECT COUNT(*)::int AS count FROM announcements a
        WHERE ${VISIBLE} AND a.created_by IS DISTINCT FROM $1
          AND NOT EXISTS (SELECT 1 FROM announcement_reads r WHERE r.announcement_id = a.id AND r.user_id = $1)`,
      [me.id, me.role, me.filialId]);
    return { count: row.count as number };
  }

  /** Ko'rinib turgan hamma e'lonni o'qilgan deb belgilaydi. */
  async readAll(actor: Actor) {
    const me = await this.me(actor.sub);
    await this.dataSource.query(
      `INSERT INTO announcement_reads (announcement_id, user_id)
       SELECT a.id, $1 FROM announcements a WHERE ${VISIBLE}
       ON CONFLICT DO NOTHING`,
      [me.id, me.role, me.filialId]);
    return { ok: true };
  }

  async create(actor: Actor, dto: { title: string; body: string; audience: Audience; filialId?: number | null; roles?: string[] | null }) {
    const me = await this.me(actor.sub);
    const target = resolveTarget(me, dto);
    if (target.filialId != null) {
      const [filial] = await this.dataSource.query(`SELECT id FROM filials WHERE id = $1`, [target.filialId]);
      if (!filial) throw new NotFoundException('Filial topilmadi.');
    }
    const title = dto.title.trim();
    const body = dto.body.trim();
    const [{ id }] = await this.dataSource.query(
      `INSERT INTO announcements (title, body, audience, roles, filial_id, created_by) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
      [title, body, target.audience, target.roles, target.filialId, me.id]);
    // Avval o'zining yozgani o'qilgan bo'lsin, keyin xabarlar fon rejimida ketadi (so'rov kutib qolmaydi).
    await this.dataSource.query(`INSERT INTO announcement_reads (announcement_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [id, me.id]);
    void this.deliver(id, me.id, title, body, target).catch((error) => this.logger.warn(`E’lon xabari yuborilmadi: ${String(error)}`));
    const [row] = await this.dataSource.query(`${SELECT} WHERE a.id = $2`, [me.id, id]);
    return { ...row, canDelete: true };
  }

  private async deliver(id: number, authorId: number, title: string, body: string, target: { audience: Audience; filialId: number | null; roles: string[] | null }) {
    const preview = body.length > 300 ? `${body.slice(0, 297)}…` : body;
    const html = `📢 <b>E’lon</b>\n<b>${escapeHtml(title)}</b>\n\n${escapeHtml(preview)}`;
    if (target.audience !== 'students') {
      const staffFilter = `u.is_active AND u.id <> $1 AND u.role <> 'tablet'
        AND ($2::int IS NULL OR u.filial_id = $2::int) AND ($3::text[] IS NULL OR u.role = ANY($3::text[]))`;
      await this.dataSource.query(
        `INSERT INTO user_notifications (user_id, kind, title, body)
         SELECT u.id, 'announcement', $4, $5 FROM users u WHERE ${staffFilter}`,
        [authorId, target.filialId, target.roles, `E’lon: ${title}`, preview]);
      const employees: Array<{ id: number }> = await this.dataSource.query(
        `SELECT e.id FROM employees e JOIN users u ON u.id = e.user_id WHERE e.status <> 'dismissed' AND ${staffFilter}`,
        [authorId, target.filialId, target.roles]);
      await this.hrNotify.toEmployees(employees.map((e) => e.id), html);
    }
    if (target.audience !== 'staff') {
      const students: Array<{ id: number }> = await this.dataSource.query(
        `SELECT id FROM school_students WHERE is_active AND ($1::int IS NULL OR filial_id = $1::int)`, [target.filialId]);
      await this.push.notifyStudents(students.map((s) => s.id), html);
    }
    this.logger.log(`E’lon #${id} yuborildi.`);
  }

  async remove(actor: Actor, id: number) {
    const me = await this.me(actor.sub);
    const [row] = await this.dataSource.query(`SELECT created_by AS "createdBy" FROM announcements WHERE id = $1 AND deleted_at IS NULL`, [id]);
    if (!row) throw new NotFoundException('E’lon topilmadi.');
    if (!canDelete(me, row)) throw new ForbiddenException('Faqat muallif yoki Yoşulli öçira oladi.');
    await this.dataSource.query(`UPDATE announcements SET deleted_at = now() WHERE id = $1`, [id]);
    return { ok: true };
  }

  /** O'quvchi kabineti: o'quvchilarga yoki hammaga yozilgan, o'z filiali yoki umumiy e'lonlar. */
  async forStudent(studentId: number) {
    return this.dataSource.query(
      `SELECT a.id, a.title, a.body, a.created_at AS "createdAt"
         FROM announcements a JOIN school_students s ON s.id = $1
        WHERE a.deleted_at IS NULL AND a.audience IN ('students', 'all') AND (a.filial_id IS NULL OR a.filial_id = s.filial_id)
        ORDER BY a.created_at DESC, a.id DESC LIMIT 30`,
      [studentId]);
  }
}
