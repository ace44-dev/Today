import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import type { FilialScope } from '../filials/filial-scope.js';
import { userInScope } from '../filials/user-scope.js';
import { slotOpen, updatedRows } from './quality-logic.js';

/** Oldindan ko'pi bilan shuncha faol yozuv. */
export const MAX_FUTURE_BOOKINGS = 2;
const DAYS_AHEAD = 7;

function nowTashkent(): { date: string; hour: number } {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tashkent', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' })
    .formatToParts(new Date());
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  return { date: `${get('year')}-${get('month')}-${get('day')}`, hour: Number(get('hour')) };
}
function addDays(iso: string, n: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
const isFuture = (date: string, hour: number, now: { date: string; hour: number }) => date > now.date || (date === now.date && hour > now.hour);

type Schedule = { userId: number; name: string; weekdays: number[]; startHour: number; endHour: number };

/** Support ish kunlari va soatlari, 1 soatlik slotga o'quvchi yozilishi (sig'im `quality_settings.slot_capacity`). */
@Injectable()
export class SupportSlotsService {
  constructor(private readonly db: DataSource) {}

  private async capacity(): Promise<number> {
    const [s] = await this.db.query(`SELECT slot_capacity AS c FROM quality_settings WHERE id = 1`);
    return Number(s?.c ?? 3);
  }

  /** O'quvchi filialidagi supportlarning keyingi 7 kunlik slotlari va o'z yozuvlari. */
  async forStudent(studentId: number) {
    // Filiali yozilmagan bo'lsa guruh filiali olinadi; umuman topilmasa — hech qaysi support ko'rsatilmaydi (boshqa filialnikilar emas).
    const [student] = await this.db.query(
      `SELECT coalesce(s.filial_id, g.filial_id) AS "filialId" FROM school_students s
         LEFT JOIN school_groups sg ON sg.id = s.group_id LEFT JOIN groups g ON g.id = sg.admin_group_id
        WHERE s.id = $1 AND s.is_active`, [studentId]);
    if (!student) throw new NotFoundException('Öquvçi topilmadi');
    const schedules: Schedule[] = await this.db.query(
      `SELECT u.id AS "userId", u.full_name AS name, s.weekdays, s.start_hour AS "startHour", s.end_hour AS "endHour"
         FROM support_schedules s JOIN users u ON u.id = s.user_id
        WHERE u.role = 'support_teacher' AND u.is_active AND cardinality(s.weekdays) > 0
          AND (u.filial_id = $1 OR EXISTS (SELECT 1 FROM user_filials uf WHERE uf.user_id = u.id AND uf.filial_id = $1))
        ORDER BY u.full_name`, [student.filialId ?? null]);
    const now = nowTashkent();
    const until = addDays(now.date, DAYS_AHEAD);
    const counts: Array<{ userId: number; date: string; hour: number; n: number }> = await this.db.query(
      `SELECT support_user_id AS "userId", slot_date::text AS date, slot_hour AS hour, count(*)::int AS n
         FROM support_bookings WHERE status = 'booked' AND slot_date BETWEEN $1 AND $2 GROUP BY 1, 2, 3`, [now.date, until]);
    const used = new Map(counts.map((c) => [`${c.userId}:${c.date}:${c.hour}`, c.n]));
    const cap = await this.capacity();
    const mine = await this.db.query(
      `SELECT b.id, b.support_user_id AS "supportUserId", u.full_name AS "supportName", b.slot_date::text AS date, b.slot_hour AS hour
         FROM support_bookings b JOIN users u ON u.id = b.support_user_id
        WHERE b.student_id = $1 AND b.status = 'booked' AND b.slot_date >= $2 ORDER BY b.slot_date, b.slot_hour`, [studentId, now.date]);
    const supports = schedules.map((s) => {
      const slots: Array<{ date: string; hour: number; free: number }> = [];
      for (let d = 0; d <= DAYS_AHEAD; d += 1) {
        const date = addDays(now.date, d);
        for (let h = s.startHour; h < s.endHour; h += 1) {
          if (!slotOpen(s, date, h) || !isFuture(date, h, now)) continue;
          slots.push({ date, hour: h, free: Math.max(0, cap - (used.get(`${s.userId}:${date}:${h}`) ?? 0)) });
        }
      }
      return { userId: s.userId, name: s.name, slots };
    }).filter((s) => s.slots.length > 0);
    return { capacity: cap, maxBookings: MAX_FUTURE_BOOKINGS, supports, mine: mine.filter((b: { date: string; hour: number }) => isFuture(b.date, b.hour, now)) };
  }

  async book(studentId: number, body: { supportUserId?: unknown; date?: unknown; hour?: unknown }) {
    const supportUserId = Number(body.supportUserId);
    const hour = Number(body.hour);
    const date = typeof body.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.date) ? body.date : '';
    if (!Number.isInteger(supportUserId) || !Number.isInteger(hour) || !date) throw new BadRequestException('Slot notögri');
    const now = nowTashkent();
    if (!isFuture(date, hour, now) || date > addDays(now.date, DAYS_AHEAD)) throw new BadRequestException('Faqat keyingi 7 kun içidagi vaqtga yozilsa böladi');
    const view = await this.forStudent(studentId);
    const support = view.supports.find((s) => s.userId === supportUserId);
    if (!support || !support.slots.some((s) => s.date === date && s.hour === hour)) throw new BadRequestException('Bu vaqt bös emas');
    if (view.mine.length >= MAX_FUTURE_BOOKINGS) throw new ConflictException(`Oldindan köpi bilan ${MAX_FUTURE_BOOKINGS} ta vaqtga yozilsa böladi`);
    return this.db.transaction(async (m) => {
      // Bir o'quvchining va bir support slotining parallel yozilishlari navbatga turadi (o'quvchi avval, keyin support).
      await m.query(`SELECT id FROM school_students WHERE id = $1 FOR UPDATE`, [studentId]);
      await m.query(`SELECT user_id FROM support_schedules WHERE user_id = $1 FOR UPDATE`, [supportUserId]);
      const [{ n }] = await m.query(
        `SELECT count(*)::int AS n FROM support_bookings WHERE support_user_id = $1 AND slot_date = $2 AND slot_hour = $3 AND status = 'booked'`,
        [supportUserId, date, hour]);
      if (n >= view.capacity) throw new ConflictException("Bu vaqt töldi, boşqasini tanlang");
      const [{ mine }] = await m.query(
        `SELECT count(*)::int AS mine FROM support_bookings WHERE student_id = $1 AND status = 'booked'
            AND (slot_date > $2 OR (slot_date = $2 AND slot_hour > $3))`, [studentId, now.date, now.hour]);
      if (mine >= MAX_FUTURE_BOOKINGS) throw new ConflictException(`Oldindan köpi bilan ${MAX_FUTURE_BOOKINGS} ta vaqtga yozilsa böladi`);
      try {
        const [row] = await m.query(
          `INSERT INTO support_bookings (support_user_id, student_id, slot_date, slot_hour) VALUES ($1, $2, $3, $4) RETURNING id`,
          [supportUserId, studentId, date, hour]);
        return { id: row.id as number };
      } catch (e) {
        if ((e as { code?: string }).code === '23505') throw new ConflictException('Bu vaqtga allaqaçon yozilgansiz');
        throw e;
      }
    });
  }

  async cancel(studentId: number, id: number) {
    const now = nowTashkent();
    const [row] = updatedRows<{ id: number }>(await this.db.query(
      `UPDATE support_bookings SET status = 'cancelled'
        WHERE id = $1 AND student_id = $2 AND status = 'booked'
          AND (slot_date > $3 OR (slot_date = $3 AND slot_hour > $4)) RETURNING id`, [id, studentId, now.date, now.hour]));
    if (!row) throw new NotFoundException('Yozuv topilmadi yoki vaqti ötgan');
    return { cancelled: true };
  }

  /** Support: bugundan boshlab o'ziga yozilganlar. */
  mine(userId: number) {
    return this.db.query(
      `SELECT b.id, b.slot_date::text AS date, b.slot_hour AS hour, s.full_name AS "studentName", sg.name AS "groupName"
         FROM support_bookings b JOIN school_students s ON s.id = b.student_id LEFT JOIN school_groups sg ON sg.id = s.group_id
        WHERE b.support_user_id = $1 AND b.status = 'booked' AND b.slot_date >= (now() AT TIME ZONE 'Asia/Tashkent')::date
        ORDER BY b.slot_date, b.slot_hour, s.full_name LIMIT 300`, [userId]);
  }

  /** Rahbariyat: filialdagi supportlar va jadvali. */
  schedules(scope: FilialScope) {
    return this.db.query(
      `SELECT u.id AS "userId", u.full_name AS name, coalesce(s.weekdays, '{}') AS weekdays,
              coalesce(s.start_hour, 9) AS "startHour", coalesce(s.end_hour, 18) AS "endHour", s.user_id IS NOT NULL AS "configured"
         FROM users u LEFT JOIN support_schedules s ON s.user_id = u.id
        WHERE u.role = 'support_teacher' AND u.is_active AND ${userInScope('u', '$1', scope)}
        ORDER BY u.full_name`, [scope.ids]);
  }

  async saveSchedule(scope: FilialScope, userId: number, body: { weekdays?: unknown; startHour?: unknown; endHour?: unknown }) {
    const weekdays = Array.isArray(body.weekdays) ? [...new Set(body.weekdays.map(Number))].sort() : [];
    const start = Number(body.startHour);
    const end = Number(body.endHour);
    if (weekdays.some((d) => !Number.isInteger(d) || d < 1 || d > 7)) throw new BadRequestException('Hafta kunlari 1–7');
    if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end > 24 || end <= start) throw new BadRequestException('Soat oraliği notögri');
    const [user] = await this.db.query(
      `SELECT u.id FROM users u WHERE u.id = $1 AND u.role = 'support_teacher' AND ${userInScope('u', '$2', scope)}`, [userId, scope.ids]);
    if (!user) throw new NotFoundException('Support topilmadi');
    await this.db.query(
      `INSERT INTO support_schedules (user_id, weekdays, start_hour, end_hour) VALUES ($1, $2, $3, $4)
       ON CONFLICT (user_id) DO UPDATE SET weekdays = EXCLUDED.weekdays, start_hour = EXCLUDED.start_hour, end_hour = EXCLUDED.end_hour, updated_at = now()`,
      [userId, weekdays, start, end]);
    return { saved: true };
  }
}
