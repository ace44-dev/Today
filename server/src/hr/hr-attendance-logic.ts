/** Davomat hisob-kitobi: toza funksiyalar (bazaga bog'liq emas). Vaqt Toshkent (UTC+5, yozgi vaqtsiz). */

const TASHKENT_OFFSET_MS = 5 * 3600_000;

/** Toshkent bo'yicha sana (YYYY-MM-DD) va kun boshidan o'tgan daqiqalar. */
export function tashkentClock(now: Date): { date: string; minutes: number; weekday: number } {
  const local = new Date(now.getTime() + TASHKENT_OFFSET_MS);
  const day = local.getUTCDay();
  return {
    date: local.toISOString().slice(0, 10),
    minutes: local.getUTCHours() * 60 + local.getUTCMinutes(),
    weekday: day === 0 ? 7 : day, // 1 = dushanba ... 7 = yakshanba
  };
}

/** "HH:MM" yoki "HH:MM:SS" ni daqiqaga aylantiradi. */
export function timeToMinutes(value: string): number {
  const [h, m] = value.split(':');
  return Number(h) * 60 + Number(m);
}

/** Ikki nuqta orasidagi masofa, metrda (haversine). */
export function distanceMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return Math.round(6_371_000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

export type ShiftRule = { startTime: string; endTime: string; graceMin: number; breakStart?: string | null; breakEnd?: string | null };

/** [from, to) oralig'idagi ish daqiqalari: smena tanaffusi bilan kesishgan qism chiqariladi. */
export function workMinutesBetween(shift: ShiftRule | null, from: number, to: number): number {
  if (to <= from) return 0;
  let minutes = to - from;
  if (shift?.breakStart && shift.breakEnd) {
    const bs = timeToMinutes(shift.breakStart), be = timeToMinutes(shift.breakEnd);
    minutes -= Math.max(0, Math.min(to, be) - Math.max(from, bs));
  }
  return Math.max(0, minutes);
}

/** Tanaffusdan kech qaytish: tanaffus tugashidan imtiyozdan ko'proq keyin qaytsa, tanaffus oxiridan hisoblanadi. */
export function breakLateMinutes(shift: ShiftRule | null, returnMinutes: number): number {
  if (!shift?.breakEnd) return 0;
  const over = returnMinutes - timeToMinutes(shift.breakEnd);
  return over > (shift.graceMin ?? 0) ? over : 0;
}

/**
 * Tanaffusning yarmi o'tgan bo'lsa xodim «Tanaffusga chiqdim»ni bosmaydi: faqat «Tanaffusdan qaytdim» bosadi,
 * chiqish vaqti smenadagi tanaffus boshlanishi deb yoziladi (avval chiqdim, darrov qaytdim bosish mantiqsiz).
 */
export function breakReturnOnly(shift: ShiftRule | null, nowMinutes: number): boolean {
  if (!shift?.breakStart || !shift.breakEnd) return false;
  const start = timeToMinutes(shift.breakStart);
  const end = timeToMinutes(shift.breakEnd);
  return nowMinutes >= start + (end - start) / 2;
}

/**
 * Ruxsat bilan ketish yoki kelish: ruxsat vaqtigacha bo'lgan qism jarimasiz (`permit`), undan tashqarisi jarima (`fine`).
 * Erta ketish: ruxsat vaqti `permitAt` dan oldin ketsa, oradagi daqiqalar jarima. Kech kelish: `permitAt` dan keyin kelsa, keyingi daqiqalar jarima.
 */
export function splitEarlyLeave(shift: ShiftRule | null, nowMinutes: number, permitAt: string | null): { fine: number; permit: number } {
  if (!shift) return { fine: 0, permit: 0 };
  const end = timeToMinutes(shift.endTime);
  if (end - nowMinutes <= shift.graceMin) return { fine: 0, permit: 0 };
  if (!permitAt) return { fine: workMinutesBetween(shift, nowMinutes, end), permit: 0 };
  const at = Math.min(end, timeToMinutes(permitAt));
  const fine = at - nowMinutes > shift.graceMin ? workMinutesBetween(shift, nowMinutes, at) : 0;
  return { fine, permit: workMinutesBetween(shift, Math.max(nowMinutes, at), end) };
}

export function splitLateArrival(shift: ShiftRule | null, nowMinutes: number, permitAt: string | null): { fine: number; permit: number } {
  const late = lateMinutes(shift, nowMinutes);
  if (!shift || late === 0) return { fine: 0, permit: 0 };
  if (!permitAt) return { fine: late, permit: 0 };
  const start = timeToMinutes(shift.startTime);
  const at = Math.max(start, timeToMinutes(permitAt));
  const fine = nowMinutes - at > shift.graceMin ? nowMinutes - at : 0;
  return { fine, permit: Math.max(0, Math.min(nowMinutes, at) - start) };
}

/** Kechikish daqiqasi: imtiyozli vaqtdan keyin kelsa, smena boshidan hisoblanadi. */
export function lateMinutes(shift: ShiftRule | null, nowMinutes: number): number {
  if (!shift) return 0;
  const start = timeToMinutes(shift.startTime);
  return nowMinutes - start > shift.graceMin ? nowMinutes - start : 0;
}

/** Erta ketish daqiqasi: smena tugashidan imtiyozdan ko'proq oldin ketsa. */
export function earlyLeaveMinutes(shift: ShiftRule | null, nowMinutes: number): number {
  if (!shift) return 0;
  const end = timeToMinutes(shift.endTime);
  return end - nowMinutes > shift.graceMin ? workMinutesBetween(shift, nowMinutes, end) : 0;
}

export type GeoCheck = { distanceM: number | null; flag: 'outside_geofence' | 'geo_weak' | 'no_geo' | null };

/** Telefon joylashuvi xatosi shu qiymatdan oshmasa ham hisobga olinadi (bino ichida GPS 30–100 m adashadi). */
export const MAX_GPS_SLACK_M = 120;
/** Aniqlik shundan yomon bo'lsa (taxminiy joylashuv: tarmoq/kompyuter), «tashqarida» deb hukm chiqarilmaydi — `geo_weak`. */
export const WEAK_GPS_M = 150;

/**
 * Joylashuvni filial markaziga solishtiradi. Radius filial chetigacha: telefonning aniqlik xatosi (accuracyM) qadar
 * qo'shimcha beriladi, shuning uchun bino ichidagi xodim «tashqarida» deb qolmaydi.
 * Koordinata yoki filial nuqtasi yo'q bo'lsa `no_geo`.
 */
export function checkGeofence(
  point: { lat?: number | null; lng?: number | null; accuracyM?: number | null },
  filial: { lat: number | null; lng: number | null; radiusM: number } | null,
): GeoCheck {
  if (point.lat == null || point.lng == null || !filial || filial.lat == null || filial.lng == null) {
    return { distanceM: null, flag: 'no_geo' };
  }
  const distanceM = distanceMeters(point.lat, point.lng, filial.lat, filial.lng);
  const slack = Math.min(Math.max(point.accuracyM ?? 0, 0), MAX_GPS_SLACK_M);
  if (distanceM - slack <= filial.radiusM) return { distanceM, flag: null };
  return { distanceM, flag: (point.accuracyM ?? 0) > WEAK_GPS_M ? 'geo_weak' : 'outside_geofence' };
}

export type DayStatus = 'working' | 'done' | 'late' | 'absent' | 'upcoming' | 'off' | 'leave' | 'rejected';

/** Xodimning kunlik holati. `record` — shu kundagi yozuv (bo'lsa). */
export function dayStatus(args: {
  record: { checkInAt: string | null; checkOutAt: string | null; lateMin: number; reviewStatus: string } | null;
  employeeStatus: string;
  shift: (ShiftRule & { workDays: number[] }) | null;
  weekday: number;
  nowMinutes: number;
  isToday: boolean;
}): DayStatus {
  const { record, employeeStatus, shift, weekday, nowMinutes, isToday } = args;
  if (record?.reviewStatus === 'rejected') return 'rejected';
  if (record?.checkInAt) {
    if (record.checkOutAt) return 'done';
    return record.lateMin > 0 ? 'late' : 'working';
  }
  if (employeeStatus === 'leave') return 'leave';
  if (!shift || !shift.workDays.includes(weekday)) return 'off';
  if (!isToday) return 'absent';
  return nowMinutes > timeToMinutes(shift.startTime) + shift.graceMin ? 'absent' : 'upcoming';
}

export type MonthDay = { date: string; checkInAt: string | null; checkOutAt: string | null; lateMin: number; workedMin: number };

/** Oylik xulosa: rejalashtirilgan ish kunlari (bugundan oldingi), kelgan, kechikkan, kelmagan va jami ishlangan daqiqa. */
export function monthSummary(args: { month: string; today: string; workDays: number[] | null; records: MonthDay[]; since?: string | null }) {
  const { month, today, workDays, records, since } = args;
  const [year, mon] = month.split('-').map(Number);
  const daysInMonth = new Date(Date.UTC(year, mon, 0)).getUTCDate();
  const byDate = new Map(records.map((r) => [r.date, r]));
  let planned = 0;
  let absent = 0;
  for (let d = 1; d <= daysInMonth; d += 1) {
    const date = `${month}-${String(d).padStart(2, '0')}`;
    if (date >= today) break;
    if (since && date < since) continue; // ishga kirishdan oldingi kunlar hisoblanmaydi
    const weekday = ((new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7) + 1;
    if (!workDays?.includes(weekday)) continue;
    planned += 1;
    if (!byDate.get(date)?.checkInAt) absent += 1;
  }
  const present = new Set(records.filter((r) => r.checkInAt).map((r) => r.date)).size;
  return {
    plannedDays: planned,
    presentDays: present,
    lateDays: new Set(records.filter((r) => r.lateMin > 0).map((r) => r.date)).size,
    absentDays: absent,
    lateMinutes: records.reduce((sum, r) => sum + r.lateMin, 0),
    workedMinutes: records.reduce((sum, r) => sum + r.workedMin, 0),
  };
}

/** Smenaning kunlik vaqti: ISO hafta kuni (1 = dushanba) → boshlanish va tugash. Ko'rsatilmagan kun smenaning umumiy vaqtini oladi. */
export type DayTimes = Record<string, { start: string; end: string }>;

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Kunlik vaqtlarni tekshiradi: faqat ish kunlari, ikkala vaqt ham SS:DD, tugash boshlanishdan keyin. Bo'sh qator tashlanadi. */
export function normalizeDayTimes(raw: unknown, workDays: number[]): { ok: true; value: DayTimes } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ok: true, value: {} };
  const value: DayTimes = {};
  for (const day of [...new Set(workDays)].sort((a, b) => a - b)) {
    const item = (raw as Record<string, unknown>)[String(day)] as { start?: unknown; end?: unknown } | undefined;
    if (!item || typeof item !== 'object') continue;
    const start = typeof item.start === 'string' ? item.start.trim() : '';
    const end = typeof item.end === 'string' ? item.end.trim() : '';
    if (!start && !end) continue;
    if (!HHMM.test(start) || !HHMM.test(end)) return { ok: false, error: 'Kunlik vaqt SS:DD ko‘rinişida bölişi kerak (ikkalasi ham)' };
    if (timeToMinutes(end) <= timeToMinutes(start)) return { ok: false, error: 'Kunlik vaqtda tugaş boşlanişdan keyin bölişi kerak' };
    value[String(day)] = { start, end };
  }
  return { ok: true, value };
}

/** Xodimning shu hafta kunidagi smena vaqti (SQL): xodimga alohida vaqt → smenaning shu kungi vaqti → smenaning umumiy vaqti. */
export function shiftTimeSql(kind: 'start' | 'end', dow: string, s = 's', e = 'e'): string {
  return `to_char(COALESCE(${e}.shift_${kind}_override, (${s}.day_times -> (${dow})::text ->> '${kind}')::time, ${s}.${kind}_time), 'HH24:MI')`;
}

/** Bugungi ISO hafta kuni, Toshkent vaqti bilan (SQL). */
export const TODAY_DOW_SQL = `extract(isodow FROM (now() AT TIME ZONE 'Asia/Tashkent'))::int`;
