import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { checkGeofence, tashkentClock } from '../hr/hr-attendance-logic.js';
import { returnedRows } from '../common/returned-rows.js';
import type { FilialScope } from '../filials/filial-scope.js';
import {
  canEndLesson, canStartLesson, isIsoDate, lessonLateMinutes, lessonState, missedSweepDue, prevEndBefore, slotsForDay,
  type DaySlot, type LessonState, type ScheduleSlot,
} from './teacher-lesson-logic.js';

const SWEEP_MS = 10 * 60_000;
const MAX_REPORT = 4000;

type GroupRow = { id: number; name: string; schedule: ScheduleSlot[] | null; filialId: number | null; filialName: string | null; teacherUserId: number | null; teacherName: string | null };
type LessonRow = {
  id: number; groupId: number; teacherUserId: number; startTime: string; endTime: string; startedAt: string | null; lateMin: number; missed: boolean;
  endedAt: string | null; endOutside: boolean; endDistanceM: number | null; startDistanceM: number | null;
  reportText: string | null; reportPhotoUrl: string | null; reportAt: string | null; teacherName: string | null;
};
export type GeoInput = { lat?: number | null; lng?: number | null; accuracy?: number | null };

const LESSON_SELECT = `
  SELECT l.id, l.group_id AS "groupId", l.teacher_user_id AS "teacherUserId", to_char(l.start_time, 'HH24:MI') AS "startTime",
         to_char(l.end_time, 'HH24:MI') AS "endTime", l.started_at AS "startedAt", l.late_min AS "lateMin", l.missed,
         l.ended_at AS "endedAt", l.end_outside AS "endOutside", l.end_distance_m AS "endDistanceM", l.start_distance_m AS "startDistanceM",
         l.report_text AS "reportText", l.report_photo_url AS "reportPhotoUrl", l.report_at AS "reportAt", lu.full_name AS "teacherName"
    FROM teacher_lessons l LEFT JOIN users lu ON lu.id = l.teacher_user_id`;

const GROUP_SELECT = `
  SELECT g.id, g.name, g.schedule, g.filial_id AS "filialId", f.name AS "filialName", t.user_id AS "teacherUserId", u.full_name AS "teacherName"
    FROM school_groups g
    JOIN groups ag ON ag.id = g.admin_group_id AND ag.is_active
    LEFT JOIN teachers t ON t.id = g.teacher_id LEFT JOIN users u ON u.id = t.user_id
    LEFT JOIN filials f ON f.id = g.filial_id`;
/** Dars bo'ladigan guruh: tugatilmagan va kamida bitta faol o'quvchisi bor. */
const LIVE_GROUP = `EXISTS (SELECT 1 FROM school_students s WHERE s.group_id = g.id AND s.is_active)`;

/** Kunning holati: tugma va nazorat belgisi uchun. Kelajakdagi kun hali boshlanmagan hisoblanadi. */
function stateFor(slot: DaySlot, record: LessonRow | null, nowMin: number, date: string, today: string): LessonState {
  if (date > today) return 'upcoming';
  return lessonState(slot, record, nowMin, date === today);
}

@Injectable()
export class TeacherLessonsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(TeacherLessonsService.name);
  private timer: NodeJS.Timeout | null = null;

  constructor(private readonly dataSource: DataSource) {}

  onModuleInit() {
    if (process.env.NODE_ENV === 'test' || process.env.VITEST) return;
    const run = () => void this.sweepMissed().catch((error) => this.logger.warn(`Boşlanmagan darslar: ${error instanceof Error ? error.message : error}`));
    this.timer = setInterval(run, SWEEP_MS);
    this.timer.unref();
    run();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  private teacherGroups(userId: number): Promise<GroupRow[]> {
    return this.dataSource.query(`${GROUP_SELECT} WHERE t.user_id = $1 AND ${LIVE_GROUP} ORDER BY g.id`, [userId]);
  }

  /** O'qituvchining bugungi darslari: jadval + yozuv holati. */
  async today(userId: number, now = new Date()) {
    const clock = tashkentClock(now);
    const groups = await this.teacherGroups(userId);
    const slots = slotsForDay(groups, clock.weekday);
    const records: LessonRow[] = await this.dataSource.query(
      `${LESSON_SELECT} WHERE l.teacher_user_id = $1 AND l.lesson_date = $2::date`, [userId, clock.date]);
    const byKey = new Map(records.map((r) => [`${r.groupId}|${r.startTime}`, r]));
    const groupById = new Map(groups.map((g) => [g.id, g]));
    return {
      date: clock.date,
      lessons: slots.map((slot) => {
        const record = byKey.get(`${slot.groupId}|${slot.startTime}`) ?? null;
        const group = groupById.get(slot.groupId);
        return {
          groupId: slot.groupId, groupName: group?.name ?? '', filialName: group?.filialName ?? null,
          startTime: slot.startTime, endTime: slot.endTime,
          state: stateFor(slot, record, clock.minutes, clock.date, clock.date),
          lesson: record,
        };
      }),
    };
  }

  /** "Darsni boşladim": bir slot uchun bitta yozuv; ikkinchi bosish birinchisini o'zgartirmaydi. */
  async start(userId: number, input: { groupId: number; startTime: string } & GeoInput, now = new Date()) {
    const clock = tashkentClock(now);
    const groups = await this.teacherGroups(userId);
    const group = groups.find((g) => g.id === input.groupId);
    if (!group) throw new NotFoundException('Bu guruh sizniki emas yoki darsi yöq.');
    const slots = slotsForDay(groups, clock.weekday);
    const slot = slots.find((s) => s.groupId === group.id && s.startTime === String(input.startTime).slice(0, 5));
    if (!slot) throw new BadRequestException('Bugun bu guruhning şu vaqtda darsi yöq.');
    if (!canStartLesson(slot.startMin, slot.endMin, clock.minutes)) {
      throw new BadRequestException(clock.minutes < slot.startMin
        ? 'Darsni boşlaşga hali erta: dars boşlanişidan 10 daqiqa oldin ochiladi.'
        : 'Dars vaqti tugagan: endi boşlab bölmaydi.');
    }
    const late = lessonLateMinutes(slot.startMin, clock.minutes, prevEndBefore(slots, slot.startMin));
    const geo = await this.geoFor(group.filialId, input);
    await this.dataSource.query(
      `INSERT INTO teacher_lessons (group_id, teacher_user_id, lesson_date, start_time, end_time, started_at, start_lat, start_lng, start_distance_m, late_min)
       VALUES ($1, $2, $3::date, $4::time, $5::time, now(), $6, $7, $8, $9)
       ON CONFLICT (group_id, lesson_date, start_time) DO NOTHING`,
      [group.id, userId, clock.date, slot.startTime, slot.endTime, input.lat ?? null, input.lng ?? null, geo.distanceM, late],
    );
    const [row] = await this.dataSource.query(
      `${LESSON_SELECT} WHERE l.group_id = $1 AND l.lesson_date = $2::date AND l.start_time = $3::time`, [group.id, clock.date, slot.startTime]);
    if (row.teacherUserId !== userId) throw new ConflictException('Bu dars boşqa öqituvçiga yozilgan.');
    if (!row.startedAt) throw new BadRequestException('Bu dars "Boşlanmadi" deb belgilangan.');
    return row as LessonRow;
  }

  /** "Darsni tugatdim": jadvaldagi tugaş vaqtidan keyin, joylaşuv tekşiriladi. */
  async end(userId: number, id: number, input: GeoInput, now = new Date()) {
    const clock = tashkentClock(now);
    const [row] = await this.dataSource.query(
      `SELECT l.id, l.teacher_user_id AS "teacherUserId", to_char(l.lesson_date, 'YYYY-MM-DD') AS "date", to_char(l.end_time, 'HH24:MI') AS "endTime",
              l.started_at AS "startedAt", l.ended_at AS "endedAt", g.filial_id AS "filialId"
         FROM teacher_lessons l JOIN school_groups g ON g.id = l.group_id WHERE l.id = $1`, [id]);
    if (!row || row.teacherUserId !== userId) throw new NotFoundException('Dars topilmadi.');
    if (row.date !== clock.date) throw new BadRequestException('Faqat bugungi darsni tugatiş mumkin.');
    if (!row.startedAt) throw new BadRequestException('Dars boşlanmagan.');
    if (row.endedAt) throw new BadRequestException('Dars allaqaçon tugatilgan.');
    const [h, m] = String(row.endTime).split(':');
    if (!canEndLesson(Number(h) * 60 + Number(m), clock.minutes)) throw new BadRequestException(`Darsni ${row.endTime} dan keyin tugatiş mumkin.`);
    const geo = await this.geoFor(row.filialId, input);
    const updated = await this.dataSource.query(
      `UPDATE teacher_lessons SET ended_at = now(), end_lat = $2, end_lng = $3, end_distance_m = $4, end_outside = $5
        WHERE id = $1 AND ended_at IS NULL RETURNING id`,
      [id, input.lat ?? null, input.lng ?? null, geo.distanceM, geo.flag === 'outside_geofence'],
    );
    if (!returnedRows(updated).length) throw new BadRequestException('Dars allaqaçon tugatilgan.');
    const [result] = await this.dataSource.query(`${LESSON_SELECT} WHERE l.id = $1`, [id]);
    return { ...(result as LessonRow), geoFlag: geo.flag };
  }

  /** Dars hisoboti: dars kuni 24:00 gacha yoziladi (qayta yozsa almaştiriladi). */
  async report(userId: number, id: number, input: { text: string; photoUrl?: string | null }, now = new Date()) {
    const clock = tashkentClock(now);
    const text = String(input.text ?? '').trim();
    if (!text) throw new BadRequestException('Hisobot matnini yozing.');
    if (text.length > MAX_REPORT) throw new BadRequestException(`Hisobot ${MAX_REPORT} belgidan oşmasin.`);
    const photo = input.photoUrl ? String(input.photoUrl) : null;
    if (photo && !/^\/uploads\/[\w./-]+$/.test(photo)) throw new BadRequestException('Rasm manzili notöğri.');
    const [row] = await this.dataSource.query(
      `SELECT teacher_user_id AS "teacherUserId", to_char(lesson_date, 'YYYY-MM-DD') AS "date", started_at AS "startedAt" FROM teacher_lessons WHERE id = $1`, [id]);
    if (!row || row.teacherUserId !== userId) throw new NotFoundException('Dars topilmadi.');
    if (row.date !== clock.date) throw new BadRequestException('Hisobot muddati tugagan: faqat dars kuni 24:00 gacha yoziladi.');
    if (!row.startedAt) throw new BadRequestException('Boşlanmagan dars uchun hisobot yozilmaydi.');
    await this.dataSource.query(
      `UPDATE teacher_lessons SET report_text = $2, report_photo_url = $3, report_at = now() WHERE id = $1`, [id, text, photo]);
    const [result] = await this.dataSource.query(`${LESSON_SELECT} WHERE l.id = $1`, [id]);
    return result as LessonRow;
  }

  /** Rahbariyat uchun: tanlangan kundagi hamma darslar (filial doirasida). */
  async control(scope: FilialScope, date?: string, now = new Date()) {
    const clock = tashkentClock(now);
    if (date && !isIsoDate(date)) throw new BadRequestException('Sana notöğri.');
    const day = date || clock.date;
    const weekdayJs = new Date(`${day}T12:00:00Z`).getUTCDay();
    const weekday = weekdayJs === 0 ? 7 : weekdayJs;
    const groups: GroupRow[] = await this.dataSource.query(
      `${GROUP_SELECT} WHERE g.filial_id = ANY($1::int[]) AND ${LIVE_GROUP} ORDER BY g.id`, [scope.ids]);
    const slots = slotsForDay(groups, weekday);
    const records: LessonRow[] = groups.length ? await this.dataSource.query(
      `${LESSON_SELECT} WHERE l.lesson_date = $1::date AND l.group_id = ANY($2::int[])`, [day, groups.map((g) => g.id)]) : [];
    const byKey = new Map(records.map((r) => [`${r.groupId}|${r.startTime}`, r]));
    const groupById = new Map(groups.map((g) => [g.id, g]));
    const items = slots.map((slot) => {
      const record = byKey.get(`${slot.groupId}|${slot.startTime}`) ?? null;
      byKey.delete(`${slot.groupId}|${slot.startTime}`);
      const g = groupById.get(slot.groupId)!;
      // Dars yozilgan bo'lsa — uni haqiqatan o'tgan o'qituvchi; aks holda guruhning hozirgi o'qituvchisi.
      return { groupId: g.id, groupName: g.name, filialName: g.filialName, teacherName: record?.teacherName ?? g.teacherName,
        startTime: slot.startTime, endTime: slot.endTime, state: stateFor(slot, record, clock.minutes, day, clock.date), lesson: record };
    });
    // Jadval keyin o'zgargan bo'lsa ham yozilgan darslar ko'rinib tursin.
    for (const record of byKey.values()) {
      const g = groupById.get(record.groupId);
      const [sh, sm] = record.startTime.split(':'); const [eh, em] = record.endTime.split(':');
      const slot = { startMin: Number(sh) * 60 + Number(sm), endMin: Number(eh) * 60 + Number(em) };
      items.push({ groupId: record.groupId, groupName: g?.name ?? '', filialName: g?.filialName ?? null, teacherName: record.teacherName ?? g?.teacherName ?? null,
        startTime: record.startTime, endTime: record.endTime, state: lessonState(slot, record, clock.minutes, day === clock.date), lesson: record });
    }
    items.sort((a, b) => a.startTime.localeCompare(b.startTime) || a.groupName.localeCompare(b.groupName));
    const count = (s: LessonState[]) => items.filter((i) => s.includes(i.state)).length;
    return {
      date: day,
      summary: {
        total: items.length,
        started: count(['running', 'can_end', 'ended', 'not_ended']),
        late: items.filter((i) => (i.lesson?.lateMin ?? 0) > 0 && !i.lesson?.missed).length,
        missed: count(['missed']),
        outside: items.filter((i) => i.lesson?.endOutside).length,
        reports: items.filter((i) => i.lesson?.reportAt).length,
      },
      items,
    };
  }

  /** Tugaş vaqti o'tgan, umuman boşlanmagan bugungi darslar "Boşlanmadi" bo'ladi: kechikiş = dars davomiyligi. */
  async sweepMissed(now = new Date()): Promise<number> {
    const clock = tashkentClock(now);
    // Tasdiqlangan ta'tildagi o'qituvchi uchun "Boşlanmadi" yozilmaydi.
    const groups: GroupRow[] = await this.dataSource.query(
      `${GROUP_SELECT} WHERE t.user_id IS NOT NULL AND ${LIVE_GROUP}
          AND NOT EXISTS (SELECT 1 FROM hr_leave_requests lr JOIN employees e ON e.id = lr.employee_id
                           WHERE e.user_id = t.user_id AND lr.status = 'approved' AND lr.kind NOT IN ('early_leave', 'late_arrival')
                             AND $1::date BETWEEN lr.date_from AND lr.date_to)
        ORDER BY g.id`, [clock.date]);
    const due = missedSweepDue(slotsForDay(groups, clock.weekday), clock.minutes);
    const teacherOf = new Map(groups.map((g) => [g.id, g.teacherUserId]));
    let created = 0;
    for (const slot of due) {
      const teacher = teacherOf.get(slot.groupId);
      if (!teacher) continue;
      const rows = await this.dataSource.query(
        `INSERT INTO teacher_lessons (group_id, teacher_user_id, lesson_date, start_time, end_time, missed, late_min)
         VALUES ($1, $2, $3::date, $4::time, $5::time, true, $6)
         ON CONFLICT (group_id, lesson_date, start_time) DO NOTHING RETURNING id`,
        [slot.groupId, teacher, clock.date, slot.startTime, slot.endTime, Math.max(0, slot.endMin - slot.startMin)],
      );
      created += rows.length;
    }
    return created;
  }

  private async geoFor(filialId: number | null, input: GeoInput) {
    const [filial] = filialId ? await this.dataSource.query(
      `SELECT geo_lat::float8 AS lat, geo_lng::float8 AS lng, geo_radius_m AS "radiusM" FROM filials WHERE id = $1`, [filialId]) : [];
    return checkGeofence(
      { lat: input.lat ?? null, lng: input.lng ?? null, accuracyM: input.accuracy ?? null },
      filial && filial.radiusM != null ? filial : filial ? { ...filial, radiusM: 100 } : null,
    );
  }
}
