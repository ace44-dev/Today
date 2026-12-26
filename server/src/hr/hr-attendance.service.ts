import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { HrProbationService } from './hr-probation.service.js';
import { HrNotifyService } from './hr-notify.service.js';
import { HrFaceService, type FaceCheck } from './hr-face.service.js';

import { applicationText, examAssignedText, leaveDecisionText, leaveRequestText, suspiciousReasons, suspiciousText } from './hr-notify-logic.js';
import type { FilialScope } from '../filials/filial-scope.js';
import type { FilialGeoDto, ReviewAttendanceDto, UpsertShiftDto } from './dto/attendance.dto.js';
import {
  breakLateMinutes, breakReturnOnly, checkGeofence, dayStatus, monthSummary, splitEarlyLeave, splitLateArrival, tashkentClock, timeToMinutes, type DayStatus,
  normalizeDayTimes, shiftTimeSql, TODAY_DOW_SQL,
} from './hr-attendance-logic.js';
import { returnedRows } from '../common/returned-rows.js';

export type MarkInput = { lat?: number | null; lng?: number | null; accuracy?: number | null; photo?: string | null; source?: 'app' | 'manual' };

const FULL_NAME = `trim(concat_ws(' ', e.last_name, e.first_name, e.middle_name))`;
const isUnique = (error: unknown) => (error as { code?: string })?.code === '23505';
const hhmm = (value: string) => value.slice(0, 5);
/** «Tanaffusdan qaytdim» bosilmagan bo'lsa, smena oxiriga shuncha daqiqa qolganda chiqiş ochiladi. */
export const BREAK_CHECKOUT_WINDOW_MIN = 30;

type EmployeeRow = {
  id: number; filial_id: number | null; status: string; shift_id: number | null; has_face: boolean;
  shift_start: string | null; shift_end: string | null; shift_grace: number | null; shift_days: number[] | null;
  break_start: string | null; break_end: string | null;
  geo_lat: string | null; geo_lng: string | null; geo_radius: number | null;
};

/**
 * Ishlangan daqiqa: kiriş–çiqiş oralig'idan smena tanaffusi (ovqatlanish) bilan kesishgan qism chiqariladi.
 * Tanaffus mahalliy (Toshkent) vaqtda saqlanadi.
 */
const WORKED_MIN_SQL = `COALESCE(GREATEST(0, round(extract(epoch FROM (a.check_out_at - a.check_in_at)) / 60
  - COALESCE(GREATEST(0, extract(epoch FROM (
      LEAST(a.check_out_at, (a.work_date + s.break_end) AT TIME ZONE 'Asia/Tashkent')
      - GREATEST(a.check_in_at, (a.work_date + s.break_start) AT TIME ZONE 'Asia/Tashkent')))), 0) / 60))::int, 0)`;

@Injectable()
export class HrAttendanceService {
  constructor(private readonly dataSource: DataSource, private readonly probation: HrProbationService, private readonly notify: HrNotifyService, private readonly face: HrFaceService) {}

  private scopeSql(scope: FilialScope, param: string): string {
    return scope.all ? `(e.filial_id = ANY(${param}::int[]) OR e.filial_id IS NULL)` : `e.filial_id = ANY(${param}::int[])`;
  }

  // ---- Smenalar ----

  async listShifts() {
    const rows = await this.dataSource.query(
      `SELECT s.id, s.name, to_char(s.start_time, 'HH24:MI') AS "startTime", to_char(s.end_time, 'HH24:MI') AS "endTime",
              s.grace_min AS "graceMin", s.work_days AS "workDays", s.is_active AS "isActive",
              to_char(s.break_start, 'HH24:MI') AS "breakStart", to_char(s.break_end, 'HH24:MI') AS "breakEnd", s.day_times AS "dayTimes",
              (SELECT count(*)::int FROM employees e WHERE e.shift_id = s.id) AS "employeeCount"
       FROM hr_shifts s ORDER BY s.id`,
    );
    return rows;
  }

  private checkShift(dto: UpsertShiftDto) {
    if (timeToMinutes(dto.endTime) <= timeToMinutes(dto.startTime)) {
      throw new BadRequestException('Tugaş vaqti boşlanişdan keyin bölişi kerak');
    }
    const bs = dto.breakStart || null, be = dto.breakEnd || null;
    if ((bs === null) !== (be === null)) throw new BadRequestException('Tanaffusning boşlaniş va tugaş vaqtini ikkalasini ham kiriting');
    if (bs && be) {
      const [s0, s1, b0, b1] = [timeToMinutes(dto.startTime), timeToMinutes(dto.endTime), timeToMinutes(bs), timeToMinutes(be)];
      if (b1 <= b0) throw new BadRequestException('Tanaffus tugaşi boşlanişidan keyin bölişi kerak');
      if (b0 < s0 || b1 > s1) throw new BadRequestException('Tanaffus smena vaqti içida bölişi kerak');
    }
    const days = [...new Set(dto.workDays)].sort((a, b) => a - b);
    const dayTimes = normalizeDayTimes(dto.dayTimes, days);
    if (!dayTimes.ok) throw new BadRequestException(dayTimes.error);
    return { days, dayTimes: JSON.stringify(dayTimes.value) };
  }

  async createShift(dto: UpsertShiftDto) {
    const { days, dayTimes } = this.checkShift(dto);
    try {
      const rows = await this.dataSource.query(
        `INSERT INTO hr_shifts (name, start_time, end_time, grace_min, work_days, break_start, break_end, day_times) VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb) RETURNING id`,
        [dto.name, dto.startTime, dto.endTime, dto.graceMin, days, dto.breakStart || null, dto.breakEnd || null, dayTimes],
      );
      return { id: rows[0].id };
    } catch (error) {
      if (isUnique(error)) throw new ConflictException('Bunday nomli smena bor');
      throw error;
    }
  }

  async updateShift(id: number, dto: UpsertShiftDto) {
    const { days, dayTimes } = this.checkShift(dto);
    try {
      const rows = returnedRows(await this.dataSource.query(
        `UPDATE hr_shifts SET name = $2, start_time = $3, end_time = $4, grace_min = $5, work_days = $6, is_active = COALESCE($7, is_active),
                break_start = $8, break_end = $9, day_times = $10::jsonb
         WHERE id = $1 RETURNING id`,
        [id, dto.name, dto.startTime, dto.endTime, dto.graceMin, days, dto.isActive ?? null, dto.breakStart || null, dto.breakEnd || null, dayTimes],
      ));
      if (!rows.length) throw new NotFoundException('Smena topilmadi');
      return { id };
    } catch (error) {
      if (isUnique(error)) throw new ConflictException('Bunday nomli smena bor');
      throw error;
    }
  }

  /** Xodimga smena biriktiradi. `times` berilsa, shu xodim uchun smena vaqti o'zgartiriladi (smenaning o'zi o'zgarmaydi). */
  async assignShift(employeeId: number, shiftId: number | null, scope: FilialScope, times?: { startTime?: string | null; endTime?: string | null }) {
    if (shiftId !== null) {
      const shift = await this.dataSource.query(`SELECT id FROM hr_shifts WHERE id = $1 AND is_active`, [shiftId]);
      if (!shift.length) throw new BadRequestException('Smena topilmadi yoki o‘chirilgan');
    }
    const start = times?.startTime || null;
    const end = times?.endTime || null;
    if ((start === null) !== (end === null)) throw new BadRequestException('Boşlanış va tugaş vaqtini birga kiriting');
    if (start !== null && start === end) throw new BadRequestException('Boşlanış va tugaş vaqti bir xil bölmasligi kerak');
    if (shiftId === null && start !== null) throw new BadRequestException('Smenasiz xodimga vaqt berib bölmaydi');
    const rows = returnedRows(await this.dataSource.query(
      `UPDATE employees e SET shift_id = $1, shift_start_override = $4, shift_end_override = $5, updated_at = now()
       WHERE e.id = $2 AND ${this.scopeSql(scope, '$3')} RETURNING e.id`,
      [shiftId, employeeId, scope.ids, start, end],
    ));
    if (!rows.length) throw new NotFoundException('Xodim topilmadi');
    return { id: employeeId, shiftId };
  }

  /** Lavozim (rol) uchun odatiy smena: shu lavozimdagi hamma xodimga (filial doirasida) biriktiriladi, yangi xodimlar ham oladi. */
  async assignPositionShift(positionId: number, shiftId: number | null, scope: FilialScope) {
    const position = await this.dataSource.query(`SELECT id FROM hr_positions WHERE id = $1`, [positionId]);
    if (!position.length) throw new NotFoundException('Lavozim topilmadi');
    if (shiftId !== null) {
      const shift = await this.dataSource.query(`SELECT id FROM hr_shifts WHERE id = $1 AND is_active`, [shiftId]);
      if (!shift.length) throw new BadRequestException('Smena topilmadi yoki o‘chirilgan');
    }
    await this.dataSource.query(`UPDATE hr_positions SET shift_id = $2 WHERE id = $1`, [positionId, shiftId]);
    const rows = returnedRows(await this.dataSource.query(
      `UPDATE employees e SET shift_id = $2, shift_start_override = NULL, shift_end_override = NULL, updated_at = now()
       WHERE e.position_id = $1 AND e.status <> 'dismissed' AND ${this.scopeSql(scope, '$3')} RETURNING e.id`,
      [positionId, shiftId, scope.ids],
    ));
    return { positionId, shiftId, updated: rows.length };
  }

  /** Xodim namuna rasmining fayl nomi (HR ko'rishi uchun). */
  async faceRefName(employeeId: number, scope: FilialScope): Promise<string> {
    const [row] = await this.dataSource.query(
      `SELECT e.photo_ref AS ref FROM employees e WHERE e.id = $1 AND ${this.scopeSql(scope, '$2')}`, [employeeId, scope.ids]);
    if (!row?.ref) throw new NotFoundException('Namuna rasm yöq');
    return row.ref as string;
  }

  /** HR/superadmin namuna yuzni o'chiradi: yangi rasm yuklanmaguncha xodim davomat qila olmaydi. */
  async resetFace(employeeId: number, scope: FilialScope) {
    const rows = returnedRows(await this.dataSource.query(
      `UPDATE employees e SET photo_ref = NULL, face_embeddings = NULL, face_source = NULL, updated_at = now() WHERE e.id = $1 AND ${this.scopeSql(scope, '$2')} RETURNING e.id`,
      [employeeId, scope.ids],
    ));
    if (!rows.length) throw new NotFoundException('Xodim topilmadi');
    return { ok: true };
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
      `SELECT e.id, e.filial_id, e.status, CASE WHEN s.id IS NULL THEN NULL ELSE e.shift_id END AS shift_id, (e.face_embeddings IS NOT NULL) AS has_face,
              ${shiftTimeSql('start', TODAY_DOW_SQL)} AS shift_start, ${shiftTimeSql('end', TODAY_DOW_SQL)} AS shift_end,
              s.grace_min AS shift_grace, s.work_days AS shift_days,
              to_char(s.break_start, 'HH24:MI') AS break_start, to_char(s.break_end, 'HH24:MI') AS break_end,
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
      ? { startTime: emp.shift_start, endTime: emp.shift_end, graceMin: emp.shift_grace ?? 0, breakStart: emp.break_start, breakEnd: emp.break_end }
      : null;
  }

  /** Bugungi tasdiqlangan ruxsat (HR yakuniy tasdig'i): kech kelish yoki erta ketish vaqti. */
  private async permitTime(employeeId: number, date: string, kind: 'early_leave' | 'late_arrival'): Promise<string | null> {
    const [row] = await this.dataSource.query(
      `SELECT to_char(time_at, 'HH24:MI') AS t FROM hr_leave_requests
       WHERE employee_id = $1 AND kind = $2 AND status = 'approved' AND $3::date BETWEEN date_from AND date_to
       ORDER BY decided_at DESC NULLS LAST LIMIT 1`,
      [employeeId, kind, date],
    );
    return (row?.t as string | undefined) ?? null;
  }

  /** Filial nuqtasi kiritilgan bo'lsa joylashuv majburiy: muammo bo'lsa yozuv rad etiladi (qo'lda tasdiqlash yo'q). */
  private assertGeo(emp: EmployeeRow, flag: string | null) {
    const configured = emp.geo_lat !== null && emp.geo_lng !== null;
    if (!flag || !configured) return;
    const text: Record<string, string> = { 'outside_geofence': 'Siz filial hududidan tashqaridasiz. Davomatni faqat filial ichida belgilaş mumkin.', 'geo_weak': 'Joylaşuv aniq emas: telefonda GPS ni yoqing va bir oz kutib qayta urining.', 'no_geo': "Joylaşuv olinmadi: telefonda joylaşuvni yoqing va Telegram'ga ruxsat bering."};
    throw new BadRequestException(text[flag] ?? 'Joylaşuv tekşiruvidan ötmadi.');
  }

  private geoOf(emp: EmployeeRow, input: MarkInput) {
    const filial = emp.filial_id !== null
      ? { lat: emp.geo_lat === null ? null : Number(emp.geo_lat), lng: emp.geo_lng === null ? null : Number(emp.geo_lng), radiusM: emp.geo_radius ?? 150 }
      : null;
    return checkGeofence({ lat: input.lat, lng: input.lng, accuracyM: input.accuracy }, filial);
  }

  async checkIn(employeeId: number, input: MarkInput, scope: FilialScope | null = null, now = new Date()) {
    const emp = await this.loadEmployee(employeeId, scope);
    const clock = tashkentClock(now);
    const manual = input.source === 'manual';
    // Qo'lda belgilashda kechikish hisoblanmaydi: HR kun oxirida ham yozishi mumkin.
    const lateSplit = manual ? { fine: 0, permit: 0 }
      : splitLateArrival(this.shiftRule(emp), clock.minutes, await this.permitTime(employeeId, clock.date, 'late_arrival'));
    const late = lateSplit.fine;
    const flags: string[] = [];
    if (lateSplit.permit > 0) flags.push('permit_late');
    let distance: number | null = null;
    let face: FaceCheck | null = null;
    if (manual) {
      flags.push('manual');
    } else {
      const geo = this.geoOf(emp, input);
      distance = geo.distanceM;
      this.assertGeo(emp, geo.flag);
      if (geo.flag) flags.push(geo.flag);
      if (!emp.has_face) throw new BadRequestException('Rasmingiz tizimga yuklanmagan. Davomat uçun HR bölimiga murojaat qiling: ular kartangizga yuz rasmingizni yuklaydi.');
      if (!input.photo) throw new BadRequestException('Selfi olinmadi: kiriş uçun yuzingizni suratga oling.');
      face = await this.face.check(employeeId, input.photo);
      if (face.status === 'no_ref') throw new BadRequestException('Rasmingiz tizimga yuklanmagan. Davomat uçun HR bölimiga murojaat qiling: ular kartangizga yuz rasmingizni yuklaydi.');
      if (face.status === 'mismatch') throw new BadRequestException('Yuz namuna rasmingizga mos kelmadi. Qayta urining; takrorlansa HR bölimiga murojaat qiling.');
      if (face.status === 'unsure') throw new BadRequestException('Yuzni aniq tanib bölmadi: yorug‘ joyda, yuzingizni to‘g‘ri tutib qayta urining.');
    }
    if (late > 0) flags.push('late');
    try {
      const rows = await this.dataSource.query(
        `INSERT INTO hr_attendance (employee_id, filial_id, work_date, check_in_at, check_in_lat, check_in_lng, check_in_dist_m,
                                    check_in_photo, late_min, flags, source, review_status, shift_id, face_status, face_score, permit_min)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
         ON CONFLICT (employee_id, work_date, shift_key) DO UPDATE
           SET check_in_at = EXCLUDED.check_in_at, check_in_lat = EXCLUDED.check_in_lat, check_in_lng = EXCLUDED.check_in_lng,
               check_in_dist_m = EXCLUDED.check_in_dist_m, check_in_photo = EXCLUDED.check_in_photo, late_min = EXCLUDED.late_min,
               flags = EXCLUDED.flags, source = EXCLUDED.source, review_status = EXCLUDED.review_status,
               face_status = EXCLUDED.face_status, face_score = EXCLUDED.face_score, permit_min = EXCLUDED.permit_min
           WHERE hr_attendance.check_in_at IS NULL
         RETURNING id`,
        [employeeId, emp.filial_id, clock.date, now, input.lat ?? null, input.lng ?? null, distance, input.photo ?? null, late,
          flags, manual ? 'manual' : 'app', 'ok', emp.shift_id,
          face?.status ?? null, face && 'score' in face ? face.score : null, lateSplit.permit],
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
      `SELECT id, check_in_at, check_out_at, flags, break_out_at, break_in_at, permit_min FROM hr_attendance WHERE employee_id = $1 AND work_date = $2 AND shift_key = COALESCE($3::int, 0)`,
      [employeeId, clock.date, emp.shift_id],
    );
    if (!current.length || !current[0].check_in_at) throw new ConflictException('Avval kiriş belgilanişi kerak');
    if (current[0].check_out_at) throw new ConflictException('Bugun chiqiş allaqachon belgilangan');
    const manual = input.source === 'manual';
    // «Tanaffusdan qaytdim» esdan chiqsa: smena oxiriga BREAK_CHECKOUT_WINDOW_MIN qolganda chiqiş ochiladi va tanaffus
    // tanaffus oxirida yopilgan deb yoziladi (jarimasiz), HR uçun `break_auto_closed` belgisi qoladi.
    const openBreak = Boolean(current[0].break_out_at && !current[0].break_in_at);
    const rule = this.shiftRule(emp);
    if (openBreak && !manual && rule) {
      const start = timeToMinutes(rule.startTime), end = timeToMinutes(rule.endTime);
      if (end > start && clock.minutes < end - BREAK_CHECKOUT_WINDOW_MIN) {
        throw new ConflictException(`Siz tanaffusdasiz: avval «Tanaffusdan qaytdim» tugmasini bosing. Smena tugaşiga ${BREAK_CHECKOUT_WINDOW_MIN} daqiqa qolganda çiqiş oçiladi.`);
      }
    }
    const earlySplit = manual ? { fine: 0, permit: 0 }
      : splitEarlyLeave(this.shiftRule(emp), clock.minutes, await this.permitTime(employeeId, clock.date, 'early_leave'));
    const early = earlySplit.fine;
    const flags = new Set<string>(current[0].flags as string[]);
    if (earlySplit.permit > 0) flags.add('permit_early');
    let distance: number | null = null;
    if (!manual) {
      const geo = this.geoOf(emp, input);
      distance = geo.distanceM;
      this.assertGeo(emp, geo.flag);
      if (geo.flag) flags.add(geo.flag);
      if (!emp.has_face) throw new BadRequestException('Rasmingiz tizimga yuklanmagan. Davomat uçun HR bölimiga murojaat qiling: ular kartangizga yuz rasmingizni yuklaydi.');
      if (!input.photo) throw new BadRequestException('Selfi olinmadi: çiqiş uçun yuzingizni suratga oling.');
      const face = await this.face.check(employeeId, input.photo);
      if (face.status === 'no_ref') throw new BadRequestException('Rasmingiz tizimga yuklanmagan. Davomat uçun HR bölimiga murojaat qiling: ular kartangizga yuz rasmingizni yuklaydi.');
      if (face.status === 'mismatch') throw new BadRequestException('Yuz namuna rasmingizga mos kelmadi. Qayta urining; takrorlansa HR bölimiga murojaat qiling.');
      if (face.status === 'unsure') throw new BadRequestException('Yuzni aniq tanib bölmadi: yorug‘ joyda, yuzingizni to‘g‘ri tutib qayta urining.');
    }
    if (early > 0) flags.add('early_leave');
    if (openBreak) flags.add('break_auto_closed');
    await this.dataSource.query(
      `UPDATE hr_attendance SET check_out_at = $2, check_out_lat = $3, check_out_lng = $4, check_out_dist_m = $5,
              check_out_photo = $6, early_leave_min = $7, flags = $8, permit_min = permit_min + $9,
              break_in_at = CASE WHEN $10::boolean THEN LEAST($2::timestamptz, GREATEST(break_out_at,
                COALESCE((work_date + $11::time) AT TIME ZONE 'Asia/Tashkent', $2::timestamptz))) ELSE break_in_at END
        WHERE id = $1`,
      [current[0].id, now, input.lat ?? null, input.lng ?? null, distance, input.photo ?? null, early, [...flags], earlySplit.permit,
        openBreak, rule?.breakEnd ?? null],
    );
    const [w] = await this.dataSource.query(
      `SELECT ${WORKED_MIN_SQL} AS n FROM hr_attendance a LEFT JOIN hr_shifts s ON s.id = a.shift_id WHERE a.id = $1`, [current[0].id]);
    const worked = Number(w?.n ?? 0);
    return { id: current[0].id as number, date: clock.date, checkOutAt: now.toISOString(), earlyLeaveMin: early, workedMin: worked, flags: [...flags] };
  }

  /**
   * Tanaffus (ovqatlanish): xodim botda «Tanaffusga çiqdim» va «Qaytdim» ni bosadi. Selfi kerak emas, faqat filial hududi tekşiriladi.
   * Qaytiş tanaffus oxiridan imtiyozdan ko'p kech bo'lsa, kechikkan daqiqalar `break_late_min` ga yoziladi va jarima hisoblanadi.
   */
  async breakMark(employeeId: number, action: 'out' | 'in', input: MarkInput, now = new Date()) {
    const emp = await this.loadEmployee(employeeId, null);
    const rule = this.shiftRule(emp);
    if (!rule?.breakStart || !rule.breakEnd) throw new BadRequestException('Smenangizda tanaffus vaqti belgilanmagan.');
    const clock = tashkentClock(now);
    const [row] = await this.dataSource.query(
      `SELECT id, check_in_at, check_out_at, break_out_at, break_in_at FROM hr_attendance WHERE employee_id = $1 AND work_date = $2 AND shift_key = COALESCE($3::int, 0)`,
      [employeeId, clock.date, emp.shift_id],
    );
    if (!row?.check_in_at) throw new ConflictException('Avval kiriş belgilanişi kerak');
    if (row.check_out_at) throw new ConflictException('Bugun chiqiş belgilangan');
    const geo = this.geoOf(emp, input);
    this.assertGeo(emp, geo.flag);
    if (action === 'out') {
      if (row.break_out_at) throw new ConflictException('Bugun tanaffusga çiqiş allaqachon belgilangan');
      await this.dataSource.query(`UPDATE hr_attendance SET break_out_at = $2 WHERE id = $1`, [row.id, now]);
      return { action, at: now.toISOString(), breakEnd: rule.breakEnd, breakLateMin: 0 };
    }
    if (row.break_in_at) throw new ConflictException('Tanaffusdan qaytiş allaqachon belgilangan');
    // «Chiqdim» bosilmagan bo'lsa: tanaffusning yarmi o'tgandan keyin faqat «qaytdim» bosiladi, chiqish = tanaffus boshlanishi.
    if (!row.break_out_at && !breakReturnOnly(rule, clock.minutes)) throw new ConflictException('Avval «Tanaffusga çiqdim» ni bosing');
    const lateMin = breakLateMinutes(rule, clock.minutes);
    await this.dataSource.query(
      `UPDATE hr_attendance SET break_in_at = $2, break_late_min = $3,
              break_out_at = COALESCE(break_out_at, ($4::date + $5::time) AT TIME ZONE 'Asia/Tashkent'),
              flags = CASE WHEN $3 > 0 THEN array_append(array_remove(flags, 'break_late'), 'break_late') ELSE flags END
       WHERE id = $1`,
      [row.id, now, lateMin, clock.date, rule.breakStart],
    );
    return { action, at: now.toISOString(), breakEnd: rule.breakEnd, breakLateMin: lateMin };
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
              s.id AS "shiftId", s.name AS "shiftName", ${shiftTimeSql('start', 'extract(isodow FROM $2::date)')} AS "startTime", ${shiftTimeSql('end', 'extract(isodow FROM $2::date)')} AS "endTime",
              s.grace_min AS "graceMin", s.work_days AS "workDays",
              a.id AS "attendanceId", a.check_in_at AS "checkInAt", a.check_out_at AS "checkOutAt", a.late_min AS "lateMin",
              a.early_leave_min AS "earlyLeaveMin", a.flags, a.review_status AS "reviewStatus", a.review_note AS "reviewNote",
              a.check_in_dist_m AS "checkInDistM", a.face_status AS "faceStatus", (e.face_embeddings IS NOT NULL) AS "hasReference", a.check_in_photo AS "checkInPhoto", a.check_out_photo AS "checkOutPhoto", a.source,
              EXISTS (SELECT 1 FROM hr_leave_requests l WHERE l.employee_id = e.id AND l.status = 'approved' AND l.kind NOT IN ('early_leave','late_arrival') AND $2::date BETWEEN l.date_from AND l.date_to) AS "onLeave"
       FROM employees e
       LEFT JOIN filials f ON f.id = e.filial_id
       LEFT JOIN hr_positions p ON p.id = e.position_id
       LEFT JOIN hr_shifts s ON s.id = e.shift_id AND s.is_active
       LEFT JOIN hr_attendance a ON a.employee_id = e.id AND a.work_date = $2 AND a.shift_key = (CASE WHEN s.id IS NULL THEN 0 ELSE e.shift_id END)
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
      const suspicious = row.reviewStatus === 'pending' && (flags.includes('outside_geofence') || flags.includes('geo_weak') || flags.includes('no_geo') || flags.includes('no_photo') || flags.includes('face_mismatch') || flags.includes('face_unsure'));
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
    if (dto.status === 'ok') {
      await this.dataSource.query(
        `UPDATE employees e SET photo_ref = a.check_in_photo FROM hr_attendance a
         WHERE a.id = $1 AND a.employee_id = e.id AND e.photo_ref IS NULL AND a.check_in_photo IS NOT NULL AND a.source = 'app'`, [id]);
    }
    return { id, status: dto.status };
  }

  // ---- Xodimning o'z ko'rinishi (Telegram Mini App) ----

  async me(employeeId: number, now = new Date()) {
    const clock = tashkentClock(now);
    const rows = await this.dataSource.query(
      `SELECT e.id, ${FULL_NAME} AS "fullName", e.status, e.filial_id AS "filialId", f.name AS "filialName", p.name AS "positionName",
              s.name AS "shiftName", ${shiftTimeSql('start', TODAY_DOW_SQL)} AS "startTime", ${shiftTimeSql('end', TODAY_DOW_SQL)} AS "endTime",
              s.grace_min AS "graceMin", s.work_days AS "workDays",
              to_char(s.break_start, 'HH24:MI') AS "breakStart", to_char(s.break_end, 'HH24:MI') AS "breakEnd",
              (f.geo_lat IS NOT NULL AND f.geo_lng IS NOT NULL) AS "geoReady", f.geo_radius_m AS "radiusM", (e.face_embeddings IS NOT NULL) AS "hasFace"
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
              flags, review_status AS "reviewStatus", break_out_at AS "breakOutAt", break_in_at AS "breakInAt",
              break_late_min AS "breakLateMin", permit_min AS "permitMin"
       FROM hr_attendance WHERE employee_id = $1 AND work_date = $2
         AND shift_key = (SELECT CASE WHEN s.id IS NULL THEN 0 ELSE e.shift_id END FROM employees e LEFT JOIN hr_shifts s ON s.id = e.shift_id AND s.is_active WHERE e.id = $1)`,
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
              ${WORKED_MIN_SQL} AS "workedMin"
       FROM hr_attendance a LEFT JOIN hr_shifts s ON s.id = a.shift_id
       WHERE a.employee_id = $1 AND to_char(a.work_date, 'YYYY-MM') = $2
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
