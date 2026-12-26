import { describe, expect, it } from 'vitest';
import {
  breakLateMinutes, breakReturnOnly, checkGeofence, dayStatus, distanceMeters, earlyLeaveMinutes, splitEarlyLeave, splitLateArrival, lateMinutes, monthSummary, tashkentClock, timeToMinutes,
  normalizeDayTimes,
} from './hr-attendance-logic.js';

const shift = { startTime: '09:00:00', endTime: '18:00:00', graceMin: 10, workDays: [1, 2, 3, 4, 5, 6] };

describe('hr-attendance-logic', () => {
  it('Toshkent sanasi UTC+5 bilan hisoblanadi', () => {
    expect(tashkentClock(new Date('2026-12-21T20:30:00Z'))).toEqual({ date: '2026-12-22', minutes: 90, weekday: 2 });
    expect(tashkentClock(new Date('2026-12-20T05:00:00Z')).weekday).toBe(7);
  });

  it('timeToMinutes soat va daqiqani o\'qiydi', () => {
    expect(timeToMinutes('09:30:00')).toBe(570);
    expect(timeToMinutes('18:00')).toBe(1080);
  });

  it('masofa metrda hisoblanadi', () => {
    expect(distanceMeters(41.55, 60.63, 41.55, 60.63)).toBe(0);
    const d = distanceMeters(41.55, 60.63, 41.5509, 60.63);
    expect(d).toBeGreaterThan(95);
    expect(d).toBeLessThan(105);
  });

  it('kechikish imtiyozdan keyin boshlanadi', () => {
    expect(lateMinutes(shift, 9 * 60 + 10)).toBe(0);
    expect(lateMinutes(shift, 9 * 60 + 11)).toBe(11);
    expect(lateMinutes(null, 700)).toBe(0);
  });

  it('erta ketish imtiyozdan ko\'p bo\'lsa hisoblanadi', () => {
    expect(earlyLeaveMinutes(shift, 17 * 60 + 55)).toBe(0);
    expect(earlyLeaveMinutes(shift, 17 * 60)).toBe(60);
    // Tanaffus (13–14) erta ketish vaqtidan chiqariladi: 10:00 da ketsa 18:00 gacha 8 soat − 1 soat tanaffus.
    expect(earlyLeaveMinutes({ ...shift, breakStart: '13:00', breakEnd: '14:00' }, 10 * 60)).toBe(7 * 60);
    expect(splitEarlyLeave({ ...shift, breakStart: '13:00', breakEnd: '14:00' }, 15 * 60, '16:00')).toEqual({ fine: 60, permit: 120 });
    expect(splitEarlyLeave(shift, 16 * 60, '16:00')).toEqual({ fine: 0, permit: 120 });
    expect(splitLateArrival(shift, 10 * 60 + 30, '10:00')).toEqual({ fine: 30, permit: 60 });
    expect(splitLateArrival(shift, 9 * 60 + 50, '10:00')).toEqual({ fine: 0, permit: 50 });
    expect(breakLateMinutes({ ...shift, breakEnd: '14:00' }, 14 * 60 + 20)).toBe(20);
  });

  it('joylashuv: radius ichida, tashqarida va nuqtasiz', () => {
    const filial = { lat: 41.55, lng: 60.63, radiusM: 150 };
    expect(checkGeofence({ lat: 41.5501, lng: 60.63 }, filial).flag).toBeNull();
    expect(checkGeofence({ lat: 41.56, lng: 60.63 }, filial).flag).toBe('outside_geofence');
    expect(checkGeofence({ lat: null, lng: null }, filial).flag).toBe('no_geo');
    // Aniqlik xatosi radiusga qo'shiladi: 60 m uzoqlik, 30 m xato, radius 50 → ichida
    const near = { lat: 41.55, lng: 60.63, radiusM: 50 };
    const p60 = { lat: 41.55 + 60 / 111_320, lng: 60.63 };
    expect(checkGeofence(p60, near).flag).toBe('outside_geofence');
    expect(checkGeofence({ ...p60, accuracyM: 30 }, near).flag).toBeNull();
    expect(checkGeofence({ ...p60, accuracyM: 5 }, near).flag).toBe('outside_geofence');
    // Aniqlik juda yomon (taxminiy joylashuv): «tashqarida» emas, «aniq emas»
    expect(checkGeofence({ lat: 41.55 + 9000 / 111_320, lng: 60.63, accuracyM: 3000 }, near).flag).toBe('geo_weak');
    expect(checkGeofence({ lat: 41.55, lng: 60.63 }, { lat: null, lng: null, radiusM: 150 }).flag).toBe('no_geo');
  });

  it('kunlik holat', () => {
    const base = { employeeStatus: 'active', shift, weekday: 2, isToday: true };
    const rec = { checkInAt: 'x', checkOutAt: null, lateMin: 0, reviewStatus: 'pending' };
    expect(dayStatus({ ...base, record: rec, nowMinutes: 600 })).toBe('working');
    expect(dayStatus({ ...base, record: { ...rec, lateMin: 15 }, nowMinutes: 600 })).toBe('late');
    expect(dayStatus({ ...base, record: { ...rec, checkOutAt: 'y' }, nowMinutes: 1100 })).toBe('done');
    expect(dayStatus({ ...base, record: { ...rec, reviewStatus: 'rejected' }, nowMinutes: 600 })).toBe('rejected');
    expect(dayStatus({ ...base, record: null, nowMinutes: 500 })).toBe('upcoming');
    expect(dayStatus({ ...base, record: null, nowMinutes: 700 })).toBe('absent');
    expect(dayStatus({ ...base, record: null, nowMinutes: 700, weekday: 7 })).toBe('off');
    expect(dayStatus({ ...base, record: null, nowMinutes: 700, employeeStatus: 'leave' })).toBe('leave');
    expect(dayStatus({ ...base, record: null, nowMinutes: 100, isToday: false })).toBe('absent');
  });

  it('oylik xulosa: bugundan oldingi ish kunlari hisoblanadi', () => {
    const rec = (date: string, lateMin = 0) => ({ date, checkInAt: 'x', checkOutAt: 'y', lateMin, workedMin: 480 });
    // 2026-12: 1-dekabr seshanba. Bugun 5-dekabr: 1,2,3,4 ish kunlari (dush-shan emas: 1=seshanba..4=juma), 5-sana hisoblanmaydi.
    const s = monthSummary({ month: '2026-12', today: '2026-12-05', workDays: [1, 2, 3, 4, 5, 6], records: [rec('2026-12-01'), rec('2026-12-02', 15), rec('2026-12-04')] });
    expect(s).toEqual({ plannedDays: 4, presentDays: 3, lateDays: 1, absentDays: 1, lateMinutes: 15, workedMinutes: 1440 });
    expect(monthSummary({ month: '2026-12', today: '2026-12-05', workDays: null, records: [] }).plannedDays).toBe(0);
    // 3-dekabrda ishga kirgan: faqat 3 va 4-sana hisoblanadi.
    const late = monthSummary({ month: '2026-12', today: '2026-12-05', workDays: [1, 2, 3, 4, 5, 6], records: [], since: '2026-12-03' });
    expect(late.plannedDays).toBe(2);
    expect(late.absentDays).toBe(2);
  });
});

describe('breakReturnOnly', () => {
  const rule = { startTime: '09:00', endTime: '18:00', graceMin: 5, breakStart: '13:00', breakEnd: '14:00' };
  it('tanaffusning yarmidan oldin «çiqdim» kerak', () => {
    expect(breakReturnOnly(rule, 13 * 60 + 29)).toBe(false);
  });
  it('yarmi ötgach faqat «qaytdim» (13:30 dan)', () => {
    expect(breakReturnOnly(rule, 13 * 60 + 30)).toBe(true);
    expect(breakReturnOnly(rule, 14 * 60 + 40)).toBe(true);
  });
  it('tanaffus belgilanmagan smenada false', () => {
    expect(breakReturnOnly({ ...rule, breakStart: null, breakEnd: null }, 13 * 60 + 45)).toBe(false);
  });
});

describe('normalizeDayTimes', () => {
  it('ish kunlaridagi to‘g‘ri vaqtlarni saralab qaytaradi', () => {
    expect(normalizeDayTimes({ '2': { start: '14:00', end: '16:00' }, '1': { start: '14:00', end: '18:00' } }, [1, 2, 3])).toEqual({
      ok: true, value: { '1': { start: '14:00', end: '18:00' }, '2': { start: '14:00', end: '16:00' } },
    });
  });
  it('ish kuni bo‘lmagan kunni va bo‘sh qatorni tashlaydi', () => {
    expect(normalizeDayTimes({ '7': { start: '10:00', end: '12:00' }, '3': { start: '', end: '' } }, [1, 3])).toEqual({ ok: true, value: {} });
  });
  it('tugash boshlanishdan oldin bo‘lsa rad etadi', () => {
    expect(normalizeDayTimes({ '1': { start: '16:00', end: '14:00' } }, [1]).ok).toBe(false);
  });
  it('noto‘g‘ri format yoki yarim to‘ldirilgan qatorni rad etadi', () => {
    expect(normalizeDayTimes({ '1': { start: '9', end: '14:00' } }, [1]).ok).toBe(false);
    expect(normalizeDayTimes({ '1': { start: '09:00', end: '' } }, [1]).ok).toBe(false);
  });
  it('null yoki obyekt bo‘lmasa bo‘sh qaytaradi', () => {
    expect(normalizeDayTimes(null, [1])).toEqual({ ok: true, value: {} });
    expect(normalizeDayTimes('x', [1])).toEqual({ ok: true, value: {} });
  });
});
