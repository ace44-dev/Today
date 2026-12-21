import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { HrProbationService } from './hr-probation.service.js';
import { HrNotifyService } from './hr-notify.service.js';
import { applicationText, examAssignedText, leaveDecisionText, leaveRequestText, suspiciousReasons, suspiciousText } from './hr-notify-logic.js';
import type { FilialScope } from '../filials/filial-scope.js';
import type { FilialGeoDto, ReviewAttendanceDto, UpsertShiftDto } from './dto/attendance.dto.js';
import {
  checkGeofence, dayStatus, earlyLeaveMinutes, lateMinutes, monthSummary, tashkentClock, timeToMinutes, type DayStatus,
} from './hr-attendance-logic.js';
import { returnedRows } from '../common/returned-rows.js';

export type MarkInput = { lat?: number | null; lng?: number | null; photo?: string | null; source?: 'app' | 'manual' };

const FULL_NAME = `trim(concat_ws(' ', e.last_name, e.first_name, e.middle_name))`;
const isUnique = (error: unknown) => (error as { code?: string })?.code === '23505';
const hhmm = (value: string) => value.slice(0, 5);

type EmployeeRow = {
  id: number; filial_id: number | null; status: string;
  shift_start: string | null; shift_end: string | null; shift_grace: number | null; shift_days: number[] | null;
  geo_lat: string | null; geo_lng: string | null; geo_radius: number | null;
};

@Injectable()
export class HrAttendanceService {
  constructor(private readonly dataSource: DataSource, private readonly probation: HrProbationService, private readonly notify: HrNotifyService) {}

  private scopeSql(scope: FilialScope, param: string): string {
    return scope.all ? `(e.filial_id = ANY(${param}::int[]) OR e.filial_id IS NULL)` : `e.filial_id = ANY(${param}::int[])`;
  }

  // ---- Smenalar ----

  async listShifts() {
    const rows = await this.dataSource.query(
      `SELECT s.id, s.name, to_char(s.start_time, 'HH24:MI') AS "startTime", to_char(s.end_time, 'HH24:MI') AS "endTime",
              s.grace_min AS "graceMin", s.work_days AS "workDays", s.is_active AS "isActive",
              (SELECT count(*)::int FROM employees e WHERE e.shift_id = s.id) AS "employeeCount"
       FROM hr_shifts s ORDER BY s.id`,
    );
    return rows;
  }

  private checkShift(dto: UpsertShiftDto) {
    if (timeToMinutes(dto.endTime) <= timeToMinutes(dto.startTime)) {
      throw new BadRequestException('Tugaş vaqti boşlanişdan keyin bölişi kerak');
    }
    return [...new Set(dto.workDays)].sort((a, b) => a - b);
  }

  async createShift(dto: UpsertShiftDto) {
    const days = this.checkShift(dto);
    try {
      const rows = await this.dataSource.query(
        `INSERT INTO hr_shifts (name, start_time, end_time, grace_min, work_days) VALUES ($1, $2, $3, $4, $5) RETURNING id`,
        [dto.name, dto.startTime, dto.endTime, dto.graceMin, days],
      );
      return { id: rows[0].id };
    } catch (error) {
      if (isUnique(error)) throw new ConflictException('Bunday nomli smena bor');
      throw error;
    }
  }

  async updateShift(id: number, dto: UpsertShiftDto) {
    const days = this.checkShift(dto);
    try {
      const rows = returnedRows(await this.dataSource.query(
        `UPDATE hr_shifts SET name = $2, start_time = $3, end_time = $4, grace_min = $5, work_days = $6, is_active = COALESCE($7, is_active)
         WHERE id = $1 RETURNING id`,
        [id, dto.name, dto.startTime, dto.endTime, dto.graceMin, days, dto.isActive ?? null],
      ));
      if (!rows.length) throw new NotFoundException('Smena topilmadi');
      return { id };
    } catch (error) {
      if (isUnique(error)) throw new ConflictException('Bunday nomli smena bor');
      throw error;
    }
  }

  async assignShift(employeeId: number, shiftId: number | null, scope: FilialScope) {
    if (shiftId !== null) {
      const shift = await this.dataSource.query(`SELECT id FROM hr_shifts WHERE id = $1 AND is_active`, [shiftId]);
      if (!shift.length) throw new BadRequestException('Smena topilmadi yoki o‘chirilgan');
    }
    const rows = returnedRows(await this.dataSource.query(
      `UPDATE employees e SET shift_id = $1, updated_at = now() WHERE e.id = $2 AND ${this.scopeSql(scope, '$3')} RETURNING e.id`,
      [shiftId, employeeId, scope.ids],
    ));
    if (!rows.length) throw new NotFoundException('Xodim topilmadi');
    return { id: employeeId, shiftId };
  }

  // ---- Filial joylashuvi ----

  listFilialGeo() {
    return this.dataSource.query(
      `SELECT id, name, geo_lat::float8 AS lat, geo_lng::float8 AS lng, geo_radius_m AS "radiusM"
       FROM filials WHERE is_active ORDER BY id`,
    );
  }

  async setFilialGeo(filialId: number, dto: FilialGeoDto) {
    const rows = returnedRows(await this.dataSource.query(
      `UPDATE filials SET geo_lat = $2, geo_lng = $3, geo_radius_m = $4 WHERE id = $1 RETURNING id`,
      [filialId, dto.lat, dto.lng, dto.radiusM],
    ));
    if (!rows.length) throw new NotFoundException('Filial topilmadi');
    return { id: filialId, ...dto };
  }

  // ---- Kirish va chiqish ----

  private async loadEmployee(employeeId: number, scope: FilialScope | null): Promise<EmployeeRow> {
    const params: unknown[] = [employeeId];
    let scopeClause = '';
    if (scope) {
      params.push(scope.ids);
      scopeClause = ` AND ${this.scopeSql(scope, '$2')}`;
    }
    const rows: EmployeeRow[] = await this.dataSource.query(
      `SELECT e.id, e.filial_id, e.status,
              to_char(s.start_time, 'HH24:MI') AS shift_start, to_char(s.end_time, 'HH24:MI') AS shift_end,
              s.grace_min AS shift_grace, s.work_days AS shift_days,
              f.geo_lat AS geo_lat, f.geo_lng AS geo_lng, f.geo_radius_m AS geo_radius
       FROM employees e
       LEFT JOIN hr_shifts s ON s.id = e.shift_id AND s.is_active
       LEFT JOIN filials f ON f.id = e.filial_id
       WHERE e.id = $1${scopeClause}`,
      params,
    );
    if (!rows.length) throw new NotFoundException('Xodim topilmadi');
    if (rows[0].status === 'dismissed') throw new BadRequestException('Ishdan bo‘shatilgan xodim uchun davomat yozilmaydi');
    return rows[0];
  }

  private shiftRule(emp: EmployeeRow) {
    return emp.shift_start && emp.shift_end
      ? { startTime: emp.shift_start, endTime: emp.shift_end, graceMin: emp.shift_grace ?? 0 }
      : null;
  }

  private geoOf(emp: EmployeeRow, input: MarkInput) {
    const filial = emp.filial_id !== null
      ? { lat: emp.geo_lat === null ? null : Number(emp.geo_lat), lng: emp.geo_lng === null ? null : Number(emp.geo_lng), radiusM: emp.geo_radius ?? 150 }
      : null;
    return checkGeofence({ lat: input.lat, lng: input.lng }, filial);
  }

  async checkIn(employeeId: number, input: MarkInput, scope: FilialScope | null = null, now = new Date()) {
    const emp = await this.loadEmployee(employeeId, scope);
    const clock = tashkentClock(now);
    const manual = input.source === 'manual';
    // Qo'lda belgilashda kechikish hisoblanmaydi: HR kun oxirida ham yozishi mumkin.
    const late = manual ? 0 : lateMinutes(this.shiftRule(emp), clock.minutes);
    const flags: string[] = [];
    let distance: number | null = null;
    if (manual) {
      flags.push('manual');
    } else {
      const geo = this.geoOf(emp, input);
      distance = geo.distanceM;
      if (geo.flag) flags.push(geo.flag);
      if (!input.photo) flags.push('no_photo');
    }
    if (late > 0) flags.push('late');
    try {
      const rows = await this.dataSource.query(
        `INSERT INTO hr_attendance (employee_id, filial_id, work_date, check_in_at, check_in_lat, check_in_lng, check_in_dist_m,
                                    check_in_photo, late_min, flags, source, review_status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
         ON CONFLICT (employee_id, work_date) DO UPDATE
           SET check_in_at = EXCLUDED.check_in_at, check_in_lat = EXCLUDED.check_in_lat, check_in_lng = EXCLUDED.check_in_lng,
               check_in_dist_m = EXCLUDED.check_in_dist_m, check_in_photo = EXCLUDED.check_in_photo, late_min = EXCLUDED.late_min,
               flags = EXCLUDED.flags, source = EXCLUDED.source, review_status = EXCLUDED.review_status
           WHERE hr_attendance.check_in_at IS NULL
         RETURNING id`,
        [employeeId, emp.filial_id, clock.date, now, input.lat ?? null, input.lng ?? null, distance, input.photo ?? null, late,
          flags, manual ? 'manual' : 'app', manual ? 'ok' : 'pending'],
      );
      if (!rows.length) throw new ConflictException('Bugun kiriş allaqachon belgilangan');
      await this.probation.accrueForCheckIn(employeeId, clock.date);
      if (!manual) void this.announceSuspicious(employeeId, emp.filial_id as number | null, flags, distance, `${String(Math.floor(clock.minutes / 60)).padStart(2, '0')}:${String(clock.minutes % 60).padStart(2, '0')}`);
      return { id: rows[0].id as number, date: clock.date, checkInAt: now.toISOString(), lateMin: late, flags };
    } catch (error) {
      if (isUnique(error)) throw new ConflictException('Bugun kiriş allaqachon belgilangan');
      throw error;
    }
  }

  /** Shubhali kiriş (joylaşuv yoki selfi muammosi) bölsa filial menejeri va HR'ga xabar. */
  private async announceSuspicious(employeeId: number, filialId: number | null, flags: string[], distanceM: number | null, time: string) {
    const reasons = suspiciousReasons(flags);
    if (!reasons.length) return;
    const [info] = await this.dataSource.query(
      `SELECT ${FULL_NAME} AS "fullName", f.name AS "filialName" FROM employees e LEFT JOIN filials f ON f.id = e.filial_id WHERE e.id = $1`, [employeeId]);
    if (!info) return;
    await this.notify.toStaff(suspiciousText({ fullName: info.fullName, filialName: info.filialName, time, reasons, distanceM }), { filialId, managers: true });
  }

  async checkOut(employeeId: number, input: MarkInput, scope: FilialScope | null = null, now = new Date()) {
    const emp = await this.loadEmployee(employeeId, scope);
    const clock = tashkentClock(now);
    const current = await this.dataSource.query(
      `SELECT id, check_in_at, check_out_at, flags FROM hr_attendance WHERE employee_id = $1 AND work_date = $2`,
      [employeeId, clock.date],
    );
    if (!current.length || !current[0].check_in_at) throw new ConflictException('Avval kiriş belgilanişi kerak');
    if (current[0].check_out_at) throw new ConflictException('Bugun chiqiş allaqachon belgilangan');
    const manual = input.source === 'manual';
    const early = manual ? 0 : earlyLeaveMinutes(this.shiftRule(emp), clock.minutes);
    const flags = new Set<string>(current[0].flags as string[]);
    let distance: number | null = null;
    if (!manual) {
      const geo = this.geoOf(emp, input);
      distance = geo.distanceM;
      if (geo.flag) flags.add(geo.flag);
      if (!input.photo) flags.add('no_photo');
    }
    if (early > 0) flags.add('early_leave');
    await this.dataSource.query(
      `UPDATE hr_attendance SET check_out_at = $2, check_out_lat = $3, check_out_lng = $4, check_out_dist_m = $5,
              check_out_photo = $6, early_leave_min = $7, flags = $8 WHERE id = $1`,
      [current[0].id, now, input.lat ?? null, input.lng ?? null, distance, input.photo ?? null, early, [...flags]],
    );
    const worked = Math.round((now.getTime() - new Date(current[0].check_in_at).getTime()) / 60_000);
    return { id: current[0].id as number, date: clock.date, checkOutAt: now.toISOString(), earlyLeaveMin: early, workedMin: worked, flags: [...flags] };
  }

  // ---- Kunlik ko'rinish ----

  async day(date: string | undefined, scope: FilialScope, filialId?: number, now = new Date()) {
    const clock = tashkentClock(now);
    const target = date ?? clock.date;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(target)) throw new BadRequestException('Sana YYYY-OO-KK ko‘rinişida bölişi kerak');
    const weekday = ((new Date(`${target}T00:00:00Z`).getUTCDay() + 6) % 7) + 1;
    const isToday = target === clock.date;
    if (filialId && !scope.ids.includes(filialId)) throw new NotFoundException('Filial topilmadi');
    const filialIds = filialId ? [filialId] : scope.ids;
    const rows = await this.dataSource.query(
      `SELECT e.id, ${FULL_NAME} AS "fullName", e.status, e.filial_id AS "filialId", f.name AS "filialName", p.name AS "positionName",
              s.id AS "shiftId", s.name AS "shiftName", to_char(s.start_time, 'HH24:MI') AS "startTime", to_char(s.end_time, 'HH24:MI') AS "endTime",
              s.grace_min AS "graceMin", s.work_days AS "workDays",
              a.id AS "attendanceId", a.check_in_at AS "checkInAt", a.check_out_at AS "checkOutAt", a.late_min AS "lateMin",
              a.early_leave_min AS "earlyLeaveMin", a.flags, a.review_status AS "reviewStatus", a.review_note AS "reviewNote",
              a.check_in_dist_m AS "checkInDistM", a.check_in_photo AS "checkInPhoto", a.check_out_photo AS "checkOutPhoto", a.source,
              EXISTS (SELECT 1 FROM hr_leave_requests l WHERE l.employee_id = e.id AND l.status = 'approved' AND $2::date BETWEEN l.date_from AND l.date_to) AS "onLeave"
       FROM employees e
       LEFT JOIN filials f ON f.id = e.filial_id
       LEFT JOIN hr_positions p ON p.id = e.position_id
       LEFT JOIN hr_shifts s ON s.id = e.shift_id AND s.is_active
       LEFT JOIN hr_attendance a ON a.employee_id = e.id AND a.work_date = $2
       WHERE ${this.scopeSql(scope, '$1')} AND ${filialId ? 'e.filial_id = ANY($1::int[])' : 'TRUE'}
         AND e.status IN ('active', 'probation', 'leave')
       ORDER BY "fullName"`,
      [filialIds, target],
    );
    const counts: Record<DayStatus | 'suspicious' | 'noShift', number> = {
      working: 0, done: 0, late: 0, absent: 0, upcoming: 0, off: 0, leave: 0, rejected: 0, suspicious: 0, noShift: 0,
    };
    const items = rows.map((row: Record<string, unknown>) => {
      const shift = row.startTime
        ? { startTime: row.startTime as string, endTime: row.endTime as string, graceMin: row.graceMin as number, workDays: row.workDays as number[] }
        : null;
      const record = row.attendanceId
        ? { checkInAt: row.checkInAt as string | null, checkOutAt: row.checkOutAt as string | null, lateMin: row.lateMin as number, reviewStatus: row.reviewStatus as string }
        : null;
      const status = dayStatus({ record, employeeStatus: row.onLeave ? 'leave' : (row.status as string), shift, weekday, nowMinutes: clock.minutes, isToday });
      counts[status] += 1;
      if (!shift) counts.noShift += 1;
      const flags = (row.flags as string[] | null) ?? [];
      const suspicious = row.reviewStatus === 'pending' && (flags.includes('outside_geofence') || flags.includes('no_geo') || flags.includes('no_photo'));
      if (suspicious) counts.suspicious += 1;
      return { ...row, workDays: undefined, hasShift: !!shift, dayStatus: status, flags, suspicious };
    });
    const present = counts.working + counts.late + counts.done;
    return {
      date: target,
      isToday,
      summary: { total: items.length, present, ...counts },
      items,
    };
  }

  // ---- Tekshiruv ----

  async review(id: number, dto: ReviewAttendanceDto, userId: number, scope: FilialScope) {
    const rows = returnedRows(await this.dataSource.query(
      `UPDATE hr_attendance a SET review_status = $2, review_note = $3, reviewed_by = $4, reviewed_at = now()
       FROM employees e
       WHERE a.id = $1 AND e.id = a.employee_id AND ${this.scopeSql(scope, '$5')}
       RETURNING a.id`,
      [id, dto.status, dto.note?.trim() || null, userId, scope.ids],
    ));
    if (!rows.length) throw new NotFoundException('Davomat yozuvi topilmadi');
    await this.probation.syncReview(id, dto.status);
    return { id, status: dto.status };
  }

  // ---- Xodimning o'z ko'rinishi (Telegram Mini App) ----

  async me(employeeId: number, now = new Date()) {
    const clock = tashkentClock(now);
    const rows = await this.dataSource.query(
      `SELECT e.id, ${FULL_NAME} AS "fullName", e.status, e.filial_id AS "filialId", f.name AS "filialName", p.name AS "positionName",
              s.name AS "shiftName", to_char(s.start_time, 'HH24:MI') AS "startTime", to_char(s.end_time, 'HH24:MI') AS "endTime",
              s.grace_min AS "graceMin", s.work_days AS "workDays",
              (f.geo_lat IS NOT NULL AND f.geo_lng IS NOT NULL) AS "geoReady", f.geo_radius_m AS "radiusM"
       FROM employees e
       LEFT JOIN filials f ON f.id = e.filial_id
       LEFT JOIN hr_positions p ON p.id = e.position_id
       LEFT JOIN hr_shifts s ON s.id = e.shift_id AND s.is_active
       WHERE e.id = $1`,
      [employeeId],
    );
    if (!rows.length || rows[0].status === 'dismissed') throw new NotFoundException('Xodim topilmadi');
    const today = await this.dataSource.query(
      `SELECT check_in_at AS "checkInAt", check_out_at AS "checkOutAt", late_min AS "lateMin", early_leave_min AS "earlyLeaveMin",
              flags, review_status AS "reviewStatus"
       FROM hr_attendance WHERE employee_id = $1 AND work_date = $2`,
      [employeeId, clock.date],
    );
    const record = today[0] ?? null;
    const state = !record?.checkInAt ? 'ready' : !record.checkOutAt ? 'working' : 'done';
    const profile = rows[0] as Record<string, unknown>;
    const workDays = (profile.workDays as number[] | null) ?? null;
    return {
      ...profile,
      workDays,
      date: clock.date,
      serverTime: now.toISOString(),
      isWorkDay: workDays ? workDays.includes(clock.weekday) : null,
      today: record,
      state,
      probation: await this.probation.mini(employeeId),
    };
  }

  /** HR/menejer ko'rishi uchun: xodim filial doirasida bo'lsa ruxsat (bo'shatilgan xodim ham ko'rinadi). */
  async assertVisible(employeeId: number, scope: FilialScope): Promise<void> {
    const rows = await this.dataSource.query(`SELECT 1 FROM employees e WHERE e.id = $1 AND ${this.scopeSql(scope, '$2')}`, [employeeId, scope.ids]);
    if (!rows.length) throw new NotFoundException('Xodim topilmadi');
  }

  async month(employeeId: number, month: string | undefined, now = new Date()) {
    const clock = tashkentClock(now);
    const target = month ?? clock.date.slice(0, 7);
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(target)) throw new BadRequestException('Oy YYYY-OO ko‘rinişida bölişi kerak');
    const [employee] = await this.dataSource.query(
      `SELECT s.work_days AS "workDays", to_char(COALESCE(e.hire_date, e.created_at::date), 'YYYY-MM-DD') AS since
       FROM employees e LEFT JOIN hr_shifts s ON s.id = e.shift_id AND s.is_active WHERE e.id = $1`,
      [employeeId],
    );
    if (!employee) throw new NotFoundException('Xodim topilmadi');
    const days = await this.dataSource.query(
      `SELECT to_char(work_date, 'YYYY-MM-DD') AS date, check_in_at AS "checkInAt", check_out_at AS "checkOutAt",
              late_min AS "lateMin", early_leave_min AS "earlyLeaveMin", flags, review_status AS "reviewStatus",
              COALESCE(GREATEST(0, round(extract(epoch FROM (check_out_at - check_in_at)) / 60))::int, 0) AS "workedMin"
       FROM hr_attendance
       WHERE employee_id = $1 AND to_char(work_date, 'YYYY-MM') = $2
       ORDER BY work_date`,
      [employeeId, target],
    );
    const summary = monthSummary({ month: target, today: clock.date, workDays: employee.workDays ?? null, records: days, since: employee.since });
    return { month: target, today: clock.date, since: employee.since as string, days, summary };
  }

  /** Menejer ko'rishi uchun selfi fayl nomi (filial doirasi tekshiriladi). */
  async selfieName(id: number, kind: 'in' | 'out', scope: FilialScope): Promise<string> {
    const column = kind === 'in' ? 'check_in_photo' : 'check_out_photo';
    const rows = await this.dataSource.query(
      `SELECT a.${column} AS name FROM hr_attendance a JOIN employees e ON e.id = a.employee_id
       WHERE a.id = $1 AND ${this.scopeSql(scope, '$2')}`,
      [id, scope.ids],
    );
    if (!rows.length || !rows[0].name) throw new NotFoundException('Selfi topilmadi');
    return rows[0].name as string;
  }
}
