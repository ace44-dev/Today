import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import type { FilialScope } from '../filials/filial-scope.js';
import { userInScope } from '../filials/user-scope.js';
import type { CreateThreadDto, PostDto } from './messages.dto.js';

type Actor = { sub: number; role: string };
type Kind = 'general' | 'appeal' | 'legal';

const ROLE_LABEL: Record<string, string> = { superadmin: 'Superadmin', manager: 'Menejer', head_manager: 'Bosh menejer', yurist: 'Yurist', teacher: 'Öqituvçi' };
/** Xodim qaysi suhbat turlarini ko'radi: admin — hammasi, menejer — umumiy va apellyatsiya, yurist — yuridik. */
const STAFF_KINDS: Record<string, Kind[]> = { superadmin: ['general', 'appeal', 'legal'], manager: ['general', 'appeal'], head_manager: ['general', 'appeal'], yurist: ['legal'] };

const THREAD_SELECT = `
  SELECT t.id::text AS id, t.kind, t.subject, t.teacher_id AS "teacherId", t.teacher_name AS "teacherName", t.status,
         t.ref_id AS "refId", t.created_at AS "createdAt", t.updated_at AS "updatedAt",
         t.teacher_seen_at AS "teacherSeenAt", t.staff_seen_at AS "staffSeenAt",
         COALESCE((SELECT json_agg(json_build_object('id', p.id::text, 'side', p.side, 'authorName', p.author_name,
                     'authorRoleLabel', p.author_role_label, 'text', p.text,
                     'at', to_char(p.at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')) ORDER BY p.at, p.id)
                   FROM message_posts p WHERE p.thread_id = t.id), '[]'::json) AS messages
  FROM message_threads t`;

@Injectable()
export class MessagesService {
  constructor(private readonly dataSource: DataSource) {}

  private kindsOf(actor: Actor): Kind[] {
    const kinds = STAFF_KINDS[actor.role];
    if (!kinds) throw new ForbiddenException('Bu bölimga ruxsat yöq.');
    return kinds;
  }

  private async nameOf(userId: number): Promise<string> {
    const [row] = await this.dataSource.query(`SELECT full_name FROM users WHERE id = $1`, [userId]);
    return row?.full_name ?? 'Xodim';
  }

  /** O'qituvchi faqat o'z suhbatlarini, xodim o'z turidagilarni ko'radi; faqat so'rov filialidagi o'qituvchilarning suhbatlari. */
  async list(actor: Actor, scope: FilialScope) {
    const threads = actor.role === 'teacher'
      ? await this.dataSource.query(`${THREAD_SELECT} WHERE t.teacher_id = $1 ORDER BY t.updated_at DESC, t.id DESC`, [actor.sub])
      : await this.dataSource.query(
        `${THREAD_SELECT} WHERE t.kind = ANY($1::text[])
           AND t.teacher_id IN (SELECT u.id FROM users u WHERE ${userInScope('u', '$2', scope)})
         ORDER BY t.updated_at DESC, t.id DESC`,
        [this.kindsOf(actor), scope.ids]);
    return { threads };
  }

  private async getFor(id: number, actor: Actor, scope: FilialScope) {
    const [thread] = await this.dataSource.query(`${THREAD_SELECT} WHERE t.id = $1`, [id]);
    if (!thread) throw new NotFoundException('Suhbat topilmadi.');
    if (actor.role === 'teacher' ? thread.teacherId !== actor.sub : !this.kindsOf(actor).includes(thread.kind)) {
      throw new NotFoundException('Suhbat topilmadi.');
    }
    if (actor.role !== 'teacher') {
      const [visible] = await this.dataSource.query(
        `SELECT 1 FROM users u WHERE u.id = $1 AND ${userInScope('u', '$2', scope)}`, [thread.teacherId, scope.ids]);
      if (!visible) throw new NotFoundException('Suhbat topilmadi.');
    }
    return thread;
  }

  async createThread(dto: CreateThreadDto, actor: Actor, scope: FilialScope) {
    const name = await this.nameOf(actor.sub);
    const id = await this.dataSource.transaction(async (manager) => {
      const [thread] = await manager.query(
        `INSERT INTO message_threads (kind, subject, teacher_id, teacher_name) VALUES ($1, $2, $3, $4) RETURNING id`,
        [dto.kind, dto.subject.trim(), actor.sub, name],
      );
      await manager.query(
        `INSERT INTO message_posts (thread_id, side, author_name, author_role_label, text) VALUES ($1, 'teacher', $2, $3, $4)`,
        [thread.id, name, ROLE_LABEL.teacher, dto.text.trim()],
      );
      return thread.id as number;
    });
    return this.getFor(id, actor, scope);
  }

  async post(id: number, dto: PostDto, actor: Actor, scope: FilialScope) {
    await this.getFor(id, actor, scope);
    const side = actor.role === 'teacher' ? 'teacher' : 'staff';
    const name = await this.nameOf(actor.sub);
    await this.dataSource.transaction(async (manager) => {
      await manager.query(
        `INSERT INTO message_posts (thread_id, side, author_name, author_role_label, text) VALUES ($1, $2, $3, $4, $5)`,
        [id, side, name, ROLE_LABEL[actor.role] ?? 'Xodim', dto.text.trim()],
      );
      await manager.query(
        `UPDATE message_threads SET updated_at = now(), status = 'open', ${side === 'teacher' ? 'teacher_seen_at' : 'staff_seen_at'} = now() WHERE id = $1`,
        [id],
      );
    });
    return this.getFor(id, actor, scope);
  }

  async setStatus(id: number, status: 'open' | 'closed', actor: Actor, scope: FilialScope) {
    await this.getFor(id, actor, scope);
    await this.dataSource.query(`UPDATE message_threads SET status = $2, updated_at = now() WHERE id = $1`, [id, status]);
    return this.getFor(id, actor, scope);
  }

  async markSeen(id: number, actor: Actor, scope: FilialScope) {
    await this.getFor(id, actor, scope);
    const column = actor.role === 'teacher' ? 'teacher_seen_at' : 'staff_seen_at';
    await this.dataSource.query(`UPDATE message_threads SET ${column} = now() WHERE id = $1`, [id]);
    return { ok: true };
  }
}
