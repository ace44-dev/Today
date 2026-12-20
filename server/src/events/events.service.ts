import { writeFilial } from '../filials/current-filial.js';
import type { FilialScope } from '../filials/filial-scope.js';
import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import type { AppealDto, AttendanceDto, CreateEventDto, ResolveAppealDto } from './events.dto.js';

const TODAY = `(now() AT TIME ZONE 'Asia/Tashkent')::date`;

const EVENT_SELECT = `
  SELECT e.id::text AS id, e.title, e.description, e.event_date::text AS date, e.event_time AS time, e.place, e.status,
         e.image_url AS "imageUrl", e.created_by_name AS "createdBy", e.created_at AS "createdAt", e.completed_at AS "completedAt", e.filial_id AS "filialId",
         COALESCE((
           SELECT json_agg(json_build_object(
             'id', r.id::text, 'name', r.name, 'kpi', r.kpi, 'slots', r.slots,
             'assignments', COALESCE((
               SELECT json_agg(json_build_object(
                 'teacherId', a.teacher_id, 'teacherName', a.teacher_name, 'takenAt', a.taken_at,
                 'attended', a.attended, 'restoredAt', a.restored_at) ORDER BY a.taken_at, a.id)
               FROM event_assignments a WHERE a.role_id = r.id), '[]'::json)
           ) ORDER BY r.id)
           FROM event_roles r WHERE r.event_id = e.id), '[]'::json) AS roles
  FROM events e`;

const APPEAL_SELECT = `
  SELECT id::text AS id, event_id::text AS "eventId", role_id::text AS "roleId", teacher_id AS "teacherId",
         teacher_name AS "teacherName", kind, reason, status, response, created_at AS "createdAt",
         resolved_at AS "resolvedAt", resolved_by AS "resolvedBy"
  FROM event_appeals`;

@Injectable()
export class EventsService {
  constructor(private readonly dataSource: DataSource) {}

  private async nameOf(userId: number): Promise<string> {
    const [row] = await this.dataSource.query(`SELECT full_name FROM users WHERE id = $1`, [userId]);
    return row?.full_name ?? 'Xodim';
  }

  /** O'qituvchi faqat o'z apellyatsiyalarini ko'radi. */
  async list(actor: { sub: number; role: string }, scope: FilialScope) {
    // Umumiy tadbirlar (filial_id NULL) hamma filialga ko'rinadi.
    const events = await this.dataSource.query(`${EVENT_SELECT} WHERE (e.filial_id IS NULL OR e.filial_id = ANY($1::int[])) ORDER BY e.created_at DESC, e.id DESC`, [scope.ids]);
    const visible = `event_id IN (SELECT id FROM events WHERE filial_id IS NULL OR filial_id = ANY($1::int[]))`;
    const appeals = actor.role === 'teacher'
      ? await this.dataSource.query(`${APPEAL_SELECT} WHERE teacher_id = $2 AND ${visible} ORDER BY created_at DESC`, [scope.ids, actor.sub])
      : await this.dataSource.query(`${APPEAL_SELECT} WHERE ${visible} ORDER BY created_at DESC`, [scope.ids]);
    return { events, appeals };
  }

  private async getEvent(id: number) {
    const [event] = await this.dataSource.query(`${EVENT_SELECT} WHERE e.id = $1`, [id]);
    if (!event) throw new NotFoundException('Tadbir topilmadi.');
    return event;
  }

  async create(dto: CreateEventDto, userId: number, scope: FilialScope) {
    const filialId = dto.common ? null : writeFilial(scope);
    const [{ today }] = await this.dataSource.query(`SELECT ${TODAY}::text AS today`);
    if (dto.date < today) throw new BadRequestException('Tadbir sanasi ötib ketgan bölmasligi kerak.');
    const names = dto.roles.map((role) => role.name.trim().toLowerCase());
    if (new Set(names).size !== names.length) throw new BadRequestException('Rol nomlari takrorlanmasligi kerak.');
    const author = await this.nameOf(userId);
    const id = await this.dataSource.transaction(async (manager) => {
      const [event] = await manager.query(
        `INSERT INTO events (title, description, event_date, event_time, place, image_url, created_by_name, filial_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
        [dto.title.trim(), dto.description?.trim() ?? '', dto.date, dto.time ?? '', dto.place?.trim() ?? '', dto.imageUrl || null, author, filialId],
      );
      for (const role of dto.roles) {
        await manager.query(`INSERT INTO event_roles (event_id, name, kpi, slots) VALUES ($1, $2, $3, $4)`, [event.id, role.name.trim(), role.kpi, role.slots]);
      }
      return event.id as number;
    });
    return this.getEvent(id);
  }

  private async lockActive(manager: DataSource['manager'], id: number, message = 'Bu tadbir faol emas.') {
    const [event] = await manager.query(`SELECT id, status, event_date::text AS date FROM events WHERE id = $1 FOR UPDATE`, [id]);
    if (!event) throw new NotFoundException('Tadbir topilmadi.');
    if (event.status !== 'active') throw new BadRequestException(message);
    return event as { id: number; status: string; date: string };
  }

  async complete(id: number) {
    await this.dataSource.transaction(async (manager) => {
      await this.lockActive(manager, id, 'Tadbir allaqaçon yakunlangan yoki bekor qilingan.');
      await manager.query(`UPDATE events SET status = 'completed', completed_at = now() WHERE id = $1`, [id]);
    });
    return this.getEvent(id);
  }

  async cancel(id: number) {
    await this.dataSource.transaction(async (manager) => {
      await this.lockActive(manager, id, 'Faqat faol tadbirni bekor qiliş mumkin.');
      await manager.query(`UPDATE events SET status = 'cancelled' WHERE id = $1`, [id]);
    });
    return this.getEvent(id);
  }

  async setAttendance(id: number, dto: AttendanceDto) {
    await this.dataSource.transaction(async (manager) => {
      await this.lockActive(manager, id, 'Yakunlangan tadbirni özgartirib bölmaydi.');
      const rows = await manager.query(
        `UPDATE event_assignments SET attended = $4 WHERE event_id = $1 AND role_id = $2 AND teacher_id = $3 RETURNING id`,
        [id, dto.roleId, dto.teacherId, dto.attended],
      );
      if (!(Array.isArray(rows[0]) ? rows[0] : rows).length) throw new NotFoundException('Iştirokçi topilmadi.');
    });
    return this.getEvent(id);
  }

  /** O'qituvchi bitta rolni band qiladi (har tadbirda faqat bitta rol). */
  async takeRole(id: number, roleId: number, teacher: { sub: number }) {
    const name = await this.nameOf(teacher.sub);
    await this.dataSource.transaction(async (manager) => {
      const event = await this.lockActive(manager, id);
      const [{ today }] = await manager.query(`SELECT ${TODAY}::text AS today`);
      if (event.date < today) throw new BadRequestException('Tadbir sanasi ötib ketgan.');
      const [mine] = await manager.query(`SELECT 1 FROM event_assignments WHERE event_id = $1 AND teacher_id = $2`, [id, teacher.sub]);
      if (mine) throw new BadRequestException('Siz bu tadbirda allaqaçon rol band qilgansiz.');
      const [role] = await manager.query(`SELECT slots FROM event_roles WHERE id = $1 AND event_id = $2`, [roleId, id]);
      if (!role) throw new NotFoundException('Rol topilmadi.');
      const [{ taken }] = await manager.query(`SELECT count(*)::int AS taken FROM event_assignments WHERE role_id = $1`, [roleId]);
      if (taken >= role.slots) throw new BadRequestException('Bu rolning örinlari band.');
      await manager.query(
        `INSERT INTO event_assignments (event_id, role_id, teacher_id, teacher_name) VALUES ($1, $2, $3, $4)`,
        [id, roleId, teacher.sub, name],
      );
    });
    return this.getEvent(id);
  }

  async releaseRole(id: number, teacher: { sub: number }) {
    await this.dataSource.transaction(async (manager) => {
      await this.lockActive(manager, id, 'Faol bölmagan tadbirda rolni bekor qilib bölmaydi.');
      await manager.query(`DELETE FROM event_assignments WHERE event_id = $1 AND teacher_id = $2`, [id, teacher.sub]);
    });
    return this.getEvent(id);
  }

  async fileAppeal(id: number, dto: AppealDto, teacher: { sub: number }) {
    const event = await this.getEvent(id);
    if (event.status === 'cancelled') throw new BadRequestException('Bekor qilingan tadbir böyiça apellyatsiya berib bölmaydi.');
    const [mine] = await this.dataSource.query(
      `SELECT role_id, attended, teacher_name FROM event_assignments WHERE event_id = $1 AND teacher_id = $2`,
      [id, teacher.sub],
    );
    if (!mine) throw new BadRequestException('Siz bu tadbirda rol band qilmagansiz.');
    const reason = dto.reason.trim();
    if (reason.length < 10) throw new BadRequestException('Nomuvofiqlikni batafsilroq yozing (kamida 10 belgi).');
    if (dto.kind === 'attendance' && mine.attended) {
      throw new BadRequestException('Siz “keldi” deb belgilangansiz — bu böyiça apellyatsiya kerak emas.');
    }
    const [pending] = await this.dataSource.query(
      `SELECT 1 FROM event_appeals WHERE event_id = $1 AND teacher_id = $2 AND status = 'pending'`,
      [id, teacher.sub],
    );
    if (pending) throw new ConflictException('Bu tadbir böyiça apellyatsiyangiz körib çiqilmoqda.');
    const [created] = await this.dataSource.query(
      `INSERT INTO event_appeals (event_id, role_id, teacher_id, teacher_name, kind, reason)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
      [id, mine.role_id, teacher.sub, mine.teacher_name, dto.kind, reason],
    );
    // Apellyatsiya xabarlar bo'limida ham suhbat sifatida ochiladi (admin/menejer javob yozadi).
    const [thread] = await this.dataSource.query(
      `INSERT INTO message_threads (kind, subject, teacher_id, teacher_name, ref_id) VALUES ('appeal', $1, $2, $3, $4) RETURNING id`,
      [`Apellyatsiya: ${event.title}`.slice(0, 200), teacher.sub, mine.teacher_name, String(created.id)],
    );
    await this.dataSource.query(
      `INSERT INTO message_posts (thread_id, side, author_name, author_role_label, text) VALUES ($1, 'teacher', $2, 'O‘qituvchi', $3)`,
      [thread.id, mine.teacher_name, reason],
    );
    const [appeal] = await this.dataSource.query(`${APPEAL_SELECT} WHERE id = $1`, [created.id]);
    return appeal;
  }

  async resolveAppeal(appealId: number, dto: ResolveAppealDto, userId: number) {
    const response = dto.response?.trim() ?? '';
    if (dto.decision === 'rejected' && response.length < 5) throw new BadRequestException('Rad etiş sababini yozing.');
    const by = await this.nameOf(userId);
    await this.dataSource.transaction(async (manager) => {
      const [appeal] = await manager.query(`SELECT * FROM event_appeals WHERE id = $1 FOR UPDATE`, [appealId]);
      if (!appeal) throw new NotFoundException('Apellyatsiya topilmadi.');
      if (appeal.status !== 'pending') throw new BadRequestException('Bu apellyatsiya allaqaçon körib çiqilgan.');
      await manager.query(
        `UPDATE event_appeals SET status = $2, response = $3, resolved_at = now(), resolved_by = $4 WHERE id = $1`,
        [appealId, dto.decision, response, by],
      );
      if (dto.decision === 'accepted' && appeal.kind === 'attendance') {
        await manager.query(
          `UPDATE event_assignments SET attended = true, restored_at = now() WHERE event_id = $1 AND teacher_id = $2`,
          [appeal.event_id, appeal.teacher_id],
        );
      }
      // Suhbatda qaror ko'rsatiladi va suhbat yopiladi.
      const [thread] = await manager.query(`SELECT id FROM message_threads WHERE kind = 'appeal' AND ref_id = $1`, [String(appealId)]);
      if (thread) {
        const verdict = dto.decision === 'accepted' ? 'Apellyatsiya qabul qilindi.' : 'Apellyatsiya rad etildi.';
        await manager.query(
          `INSERT INTO message_posts (thread_id, side, author_name, author_role_label, text) VALUES ($1, 'staff', $2, 'Administratsiya', $3)`,
          [thread.id, by, response ? `${verdict} ${response}` : verdict],
        );
        await manager.query(`UPDATE message_threads SET status = 'closed', updated_at = now(), staff_seen_at = now() WHERE id = $1`, [thread.id]);
      }
    });
    const [updated] = await this.dataSource.query(`${APPEAL_SELECT} WHERE id = $1`, [appealId]);
    return updated;
  }
}
