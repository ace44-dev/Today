import { describe, expect, it } from 'vitest';
import { attendanceWindowOf } from './attendance-window.js';

const base = { attendanceAt: null, attendanceRole: null, startsAt: '2026-12-14T05:00:00.000Z', deadlineAt: '2026-12-14T05:15:00.000Z', expired: false };

describe('attendanceWindowOf', () => {
  it('olinmagan va muddati o‘tmagan davomat ochiq', () => {
    expect(attendanceWindowOf(base, 15)).toEqual({ state: 'open', startsAt: base.startsAt, deadlineAt: base.deadlineAt, graceMinutes: 15 });
  });

  it('muddati o‘tgan va olinmagan davomat yopiladi (menejer oladi)', () => {
    expect(attendanceWindowOf({ ...base, expired: true }, 15).state).toBe('locked');
  });

  it('o‘qituvchi olgan davomatni o‘qituvchi o‘zgartira oladi', () => {
    expect(attendanceWindowOf({ ...base, expired: true, attendanceAt: new Date(), attendanceRole: 'teacher' }, 15).state).toBe('taken');
  });

  it('menejer yoki superadmin olgan davomatni o‘qituvchi o‘zgartira olmaydi', () => {
    expect(attendanceWindowOf({ ...base, expired: true, attendanceAt: new Date(), attendanceRole: 'manager' }, 15).state).toBe('taken_by_staff');
    expect(attendanceWindowOf({ ...base, attendanceAt: new Date(), attendanceRole: 'superadmin' }, 15).state).toBe('taken_by_staff');
  });

  it('eski darslar (rol yozilmagan) o‘qituvchi olgan deb hisoblanadi', () => {
    expect(attendanceWindowOf({ ...base, expired: true, attendanceAt: new Date(), attendanceRole: null }, 15).state).toBe('taken');
  });

  it('jadvalsiz kun (boshlanish vaqti yo‘q) hech qachon yopilmaydi', () => {
    const win = attendanceWindowOf({ ...base, startsAt: null, deadlineAt: null, expired: false }, 15);
    expect(win).toMatchObject({ state: 'open', startsAt: null, deadlineAt: null });
  });
});
