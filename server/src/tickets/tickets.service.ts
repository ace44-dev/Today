import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';

type Actor = { sub: number; role: string };
export const DEPARTMENTS = ['superadmin', 'hr', 'finance', 'manager', 'academic', 'legal'] as const;
export type Department = (typeof DEPARTMENTS)[number];
export const TICKET_STATUSES = ['new', 'in_progress', 'resolved', 'rejected'] as const;
export type TicketStatus = (typeof TICKET_STATUSES)[number];

/** Anonim yuborish mumkin bo'lgan bo'limlar: muallifni faqat superadmin ko'radi. */
export const ANONYMOUS_DEPARTMENTS: readonly Department[] = ['superadmin', 'hr', 'legal'];
export const ANONYMOUS_NAME = 'Anonim xodim';

export const DEPARTMENT_LABEL: Record<Department, string> = {
  superadmin: 'Rahbariyat (superadmin)', hr: 'HR bo‘limi', finance: 'Moliya bo‘limi', manager: 'Filial boshqaruvi (menejer)',
  academic: 'O‘quv bo‘limi (head teacher)', legal: 'Yurist',
};

/** Qaysi rol qaysi bo'lim murojaatlarini ko'radi ("manager" — faqat o'z filialinikini). */
const HANDLER_ROLES: Record<Department, string[]> = {
  superadmin: [], hr: ['hr'], finance: ['chief_accountant'], manager: ['head_manager', 'manager'], academic: ['head_teacher'], legal: ['yurist'],
};

/** Murojaat yuborish mumkin bo'lgan bo'limlar: yuristga ishni faqat Yoshulli yo'naltiradi (har ish pullik). */
export function sendableDepartments(role: string): Department[] {
  return role === 'superadmin' ? [...DEPARTMENTS] : DEPARTMENTS.filter((dept) => dept !== 'legal');
}

/** Foydalanuvchi ko'radigan bo'limlar (superadmin — hammasi). */
function departmentsOf(role: string): Department[] {
  if (role === 'superadmin') return [...DEPARTMENTS];
  return DEPARTMENTS.filter((dept) => HANDLER_ROLES[dept].includes(role));
}

const TICKET_SELECT = `
  SELECT t.id, t.department, t.is_anonymous AS "isAnonymous", t.subject, t.status, t.filial_id AS "filialId", f.name AS "filialName",
         t.author_id AS "authorId", a.full_name AS "authorName", a.role AS "authorRole",
         t.assignee_id AS "assigneeId", s.full_name AS "assigneeName", s.role AS "assigneeRole",
         ab.full_name AS "assignedByName", t.assigned_at AS "assignedAt",
         t.resolution, rb.full_name AS "resolvedByName", t.resolved_at AS "resolvedAt",
         t.author_seen_at AS "authorSeenAt", t.staff_seen_at AS "staffSeenAt", t.created_at AS "createdAt", t.updated_at AS "updatedAt",
         COALESCE((SELECT json_agg(json_build_object('id', p.id, 'authorId', p.author_id, 'authorName', pu.full_name, 'authorRole', pu.role,
                     'text', p.text, 'system', p.system, 'at', p.at) ORDER BY p.at, p.id)
                   FROM staff_ticket_posts p LEFT JOIN users pu ON pu.id = p.author_id WHERE p.ticket_id = t.id), '[]'::json) AS posts
  FROM staff_tickets t
  JOIN users a ON a.id = t.author_id
  LEFT JOIN users s ON s.id = t.assignee_id
  LEFT JOIN users ab ON ab.id = t.assigned_by
  LEFT JOIN users rb ON rb.id = t.resolved_by
  LEFT JOIN filials f ON f.id = t.filial_id`;

@Injectable()
export class TicketsService {
  constructor(private readonly dataSource: DataSource) {}

  private async me(db: DataSource | EntityManager, userId: number) {
    const [user] = await db.query(`SELECT id, full_name AS "fullName", role, filial_id AS "filialId" FROM users WHERE id = $1`, [userId]);
    if (!user) throw new ForbiddenException();
    return user as { id: number; fullName: string; role: string; filialId: number | null };
  }

  /** Bo'lim mas'ullari (xabar uchun): superadmin har doim, menejer — faqat murojaat filiali. */
  private async notifyHandlers(db: EntityManager, department: Department, filialId: number | null, title: string, body: string, except: number) {
    await db.query(
      `INSERT INTO user_notifications (user_id, kind, title, body)
       SELECT u.id, 'ticket', $1, $2 FROM users u
       WHERE u.is_active AND u.id <> $5 AND (
         u.role = 'superadmin'
         OR (u.role = ANY($3::text[]) AND (u.role <> 'manager' OR u.filial_id = $4::int)))`,
      [title, body, HANDLER_ROLES[department], filialId, except]);
  }

  /**
   * Anonim murojaatda muallif ismi, roli, filiali va yozuvlaridagi izi yashiriladi; faqat muallifning o'zi va superadmin ko'radi.
   * Mas'ulga yo'naltirilgan xodim ham muallifni ko'rmaydi.
   */
  private present<T extends { isAnonymous?: boolean; authorId: number; posts?: { authorId: number; authorName?: string | null; authorRole?: string | null }[] }>(
    row: T, viewer: { id: number; role: string }) {
    if (!row.isAnonymous || viewer.role === 'superadmin' || row.authorId === viewer.id) return row;
    const authorId = row.authorId;
    return {
      ...row,
      authorId: 0,
      authorName: ANONYMOUS_NAME,
      authorRole: null,
      filialId: null,
      filialName: null,
      posts: (row.posts ?? []).map((post) => (post.authorId === authorId ? { ...post, authorId: 0, authorName: ANONYMOUS_NAME, authorRole: null } : post)),
    };
  }

  private async notify(db: EntityManager, userId: number | null, title: string, body: string) {
    if (!userId) return;
    await db.query(`INSERT INTO user_notifications (user_id, kind, title, body) VALUES ($1, 'ticket', $2, $3)`, [userId, title, body]);
  }

  /** Murojaatni ko'ra oladimi va mas'ul sifatidami. */
  private async access(db: DataSource | EntityManager, id: number, actor: Actor) {
    const [ticket] = await db.query(
      `SELECT id, author_id AS "authorId", assignee_id AS "assigneeId", is_anonymous AS "isAnonymous", department, filial_id AS "filialId", status, subject
       FROM staff_tickets WHERE id = $1`, [id]);
    if (!ticket) throw new NotFoundException('Murojaat topilmadi.');
    const me = await this.me(db, actor.sub);
    const handler = departmentsOf(me.role).includes(ticket.department)
      && (me.role !== 'manager' || ticket.filialId === me.filialId);
    const staff = handler || ticket.assigneeId === me.id;
    if (!staff && ticket.authorId !== me.id) throw new NotFoundException('Murojaat topilmadi.');
    return { ticket, me, staff, handler, author: ticket.authorId === me.id };
  }

  async list(actor: Actor) {
    const me = await this.me(this.dataSource, actor.sub);
    const mine = await this.dataSource.query(`${TICKET_SELECT} WHERE t.author_id = $1 ORDER BY t.updated_at DESC LIMIT 200`, [me.id]);
    const depts = departmentsOf(me.role);
    const inbox = await this.dataSource.query(
      `${TICKET_SELECT}
       WHERE t.author_id <> $1 AND (
         t.assignee_id = $1
         OR (t.department = ANY($2::text[]) AND ($3::text <> 'manager' OR t.filial_id = $4::int)))
       ORDER BY (t.status IN ('new', 'in_progress')) DESC, t.updated_at DESC LIMIT 300`,
      [me.id, depts, me.role, me.filialId]);
    return {
      mine: mine.map((row: { isAnonymous: boolean; authorId: number }) => this.present(row, me)),
      inbox: inbox.map((row: { isAnonymous: boolean; authorId: number }) => this.present(row, me)),
      canRoute: me.role === 'superadmin' || depts.length > 0, departments: DEPARTMENT_LABEL,
      anonymousDepartments: ANONYMOUS_DEPARTMENTS, sendDepartments: sendableDepartments(me.role) };
  }

  /** Yo'naltirish uchun xodimlar ro'yxati. */
  async staff(actor: Actor) {
    const me = await this.me(this.dataSource, actor.sub);
    if (me.role !== 'superadmin' && departmentsOf(me.role).length === 0) throw new ForbiddenException();
    return this.dataSource.query(
      `SELECT u.id, u.full_name AS "fullName", u.role, f.name AS "filialName"
       FROM users u LEFT JOIN filials f ON f.id = u.filial_id
       WHERE u.is_active AND u.role NOT IN ('tablet', 'student') ORDER BY u.full_name LIMIT 1000`);
  }

  async create(dto: { department: Department; subject: string; text: string; anonymous?: boolean }, actor: Actor) {
    const anonymous = dto.anonymous === true;
    if (anonymous && !ANONYMOUS_DEPARTMENTS.includes(dto.department)) throw new BadRequestException('Bu bo‘limga anonim murojaat yuborib bo‘lmaydi.');
    if (!sendableDepartments(actor.role).includes(dto.department)) throw new ForbiddenException('Yuristga ishni faqat Yoshulli yo‘naltiradi.');
    const subject = dto.subject.trim();
    const text = dto.text.trim();
    if (subject.length < 3) throw new BadRequestException('Mavzuni yozing.');
    if (text.length < 5) throw new BadRequestException('Muammoni batafsilroq yozing.');
    return this.dataSource.transaction(async (db) => {
      const me = await this.me(db, actor.sub);
      const [ticket] = await db.query(
        `INSERT INTO staff_tickets (author_id, filial_id, department, subject, author_seen_at, is_anonymous) VALUES ($1, $2, $3, $4, now(), $5) RETURNING id`,
        [me.id, me.filialId, dto.department, subject, anonymous]);
      await db.query(`INSERT INTO staff_ticket_posts (ticket_id, author_id, text) VALUES ($1, $2, $3)`, [ticket.id, me.id, text]);
      await this.notifyHandlers(db, dto.department, me.filialId, `Yangi murojaat: ${subject}`,
        `${anonymous ? ANONYMOUS_NAME : me.fullName}: ${text.slice(0, 300)}`, me.id);
      const [row] = await db.query(`${TICKET_SELECT} WHERE t.id = $1`, [ticket.id]);
      return this.present(row, me);
    });
  }

  async post(id: number, text: string, actor: Actor) {
    const body = text.trim();
    if (!body) throw new BadRequestException('Xabar bo‘sh.');
    return this.dataSource.transaction(async (db) => {
      const { ticket, me, staff, author } = await this.access(db, id, actor);
      if (ticket.status === 'resolved' || ticket.status === 'rejected') {
        if (!author) throw new ConflictException('Murojaat yopilgan.');
        // Muallif yopilgan murojaatga yozsa, u qayta ochiladi.
        await db.query(`UPDATE staff_tickets SET status = 'in_progress', resolved_at = NULL WHERE id = $1`, [id]);
      }
      await db.query(`INSERT INTO staff_ticket_posts (ticket_id, author_id, text) VALUES ($1, $2, $3)`, [id, me.id, body]);
      if (author) {
        await db.query(`UPDATE staff_tickets SET updated_at = now(), author_seen_at = now(), staff_seen_at = NULL WHERE id = $1`, [id]);
        const who = ticket.isAnonymous ? ANONYMOUS_NAME : me.fullName;
        if (ticket.assigneeId) await this.notify(db, ticket.assigneeId, `Murojaatga javob: ${ticket.subject}`, `${who}: ${body.slice(0, 300)}`);
        else await this.notifyHandlers(db, ticket.department, ticket.filialId, `Murojaatga javob: ${ticket.subject}`, `${who}: ${body.slice(0, 300)}`, me.id);
      } else if (staff) {
        await db.query(
          `UPDATE staff_tickets SET updated_at = now(), staff_seen_at = now(), author_seen_at = NULL,
             status = CASE WHEN status = 'new' THEN 'in_progress' ELSE status END WHERE id = $1`, [id]);
        await this.notify(db, ticket.authorId, `Murojaatingizga javob: ${ticket.subject}`, `${me.fullName}: ${body.slice(0, 300)}`);
      }
      const [row] = await db.query(`${TICKET_SELECT} WHERE t.id = $1`, [id]);
      return this.present(row, me);
    });
  }

  async assign(id: number, assigneeId: number, note: string | undefined, actor: Actor) {
    return this.dataSource.transaction(async (db) => {
      const { ticket, me, handler } = await this.access(db, id, actor);
      if (!handler) throw new ForbiddenException('Yo‘naltirish faqat superadmin yoki bo‘lim mas‘uli uchun.');
      const [target] = await db.query(`SELECT id, full_name AS "fullName", role FROM users WHERE id = $1 AND is_active`, [assigneeId]);
      if (!target || target.role === 'tablet') throw new BadRequestException('Xodim topilmadi.');
      // Anonim murojaatda xato muallifni fosh qilib qo'yadi (xodimlarni birma-bir sinab topish mumkin), shuning uchun tekshirilmaydi.
      if (!ticket.isAnonymous && target.id === ticket.authorId) throw new BadRequestException('Murojaatni muallifining o‘ziga yo‘naltirib bo‘lmaydi.');
      await db.query(
        `UPDATE staff_tickets SET assignee_id = $2, assigned_by = $3, assigned_at = now(), updated_at = now(),
           status = CASE WHEN status IN ('resolved', 'rejected') THEN status ELSE 'in_progress' END WHERE id = $1`,
        [id, target.id, me.id]);
      const extra = (note ?? '').trim();
      await db.query(`INSERT INTO staff_ticket_posts (ticket_id, author_id, text, system) VALUES ($1, $2, $3, true)`,
        [id, me.id, `${me.fullName} murojaatni ${target.fullName} ga yo‘naltirdi.${extra ? ` Izoh: ${extra}` : ''}`]);
      await this.notify(db, target.id, `Sizga murojaat yo‘naltirildi: ${ticket.subject}`, `${me.fullName} yo‘naltirdi.${extra ? ` ${extra}` : ''} «Murojaatlar» bo‘limida ko‘ring.`);
      await this.notify(db, ticket.authorId, `Murojaatingiz mas‘ulga yo‘naltirildi`, `«${ticket.subject}»: ${target.fullName} ko‘rib chiqadi.`);
      const [row] = await db.query(`${TICKET_SELECT} WHERE t.id = $1`, [id]);
      return this.present(row, me);
    });
  }

  async setStatus(id: number, status: TicketStatus, resolution: string | undefined, actor: Actor) {
    return this.dataSource.transaction(async (db) => {
      const { ticket, me, staff } = await this.access(db, id, actor);
      if (!staff) throw new ForbiddenException('Holatni faqat mas‘ul o‘zgartiradi.');
      const text = (resolution ?? '').trim();
      const closing = status === 'resolved' || status === 'rejected';
      if (closing && text.length < 3) throw new BadRequestException('Natijani (nima qilindi yoki nega rad etildi) yozing.');
      await db.query(
        `UPDATE staff_tickets SET status = $2, updated_at = now(),
           resolution = CASE WHEN $3::boolean THEN $4 ELSE resolution END,
           resolved_by = CASE WHEN $3::boolean THEN $5::int ELSE NULL END,
           resolved_at = CASE WHEN $3::boolean THEN now() ELSE NULL END,
           author_seen_at = NULL
         WHERE id = $1`, [id, status, closing, text, me.id]);
      const label = { new: 'yangi', in_progress: 'ko‘rib chiqilmoqda', resolved: 'hal qilindi', rejected: 'rad etildi' }[status];
      await db.query(`INSERT INTO staff_ticket_posts (ticket_id, author_id, text, system) VALUES ($1, $2, $3, true)`,
        [id, me.id, `Holat: ${label}.${text ? ` ${text}` : ''}`]);
      await this.notify(db, ticket.authorId, `Murojaatingiz ${label}: ${ticket.subject}`, text || `${me.fullName} holatni o‘zgartirdi.`);
      const [row] = await db.query(`${TICKET_SELECT} WHERE t.id = $1`, [id]);
      return this.present(row, me);
    });
  }

  async seen(id: number, actor: Actor) {
    const { author, staff } = await this.access(this.dataSource, id, actor);
    if (author) await this.dataSource.query(`UPDATE staff_tickets SET author_seen_at = now() WHERE id = $1`, [id]);
    else if (staff) await this.dataSource.query(`UPDATE staff_tickets SET staff_seen_at = now() WHERE id = $1`, [id]);
    return { ok: true };
  }
}
