import { describe, expect, it } from 'vitest';
import { attemptDeadline, examNoticeText, parseWindow, placeLabel, rankEmployees, windowState } from './hr-exam-session-logic.js';

const NOW = new Date('2026-12-27T10:00:00Z'); // Toshkent: 15:00

describe('imtihon vaqti', () => {
  it('Toshkent vaqtida sana va soatdan oraliq yasaydi', () => {
    const w = parseWindow('2026-12-28', '09:00', '10:30', NOW);
    expect(w.startsAt.toISOString()).toBe('2026-12-28T04:00:00.000Z');
    expect(w.endsAt.toISOString()).toBe('2026-12-28T05:30:00.000Z');
  });

  it('tugash boshlanishdan keyin va kelajakda bo‘lishi shart', () => {
    expect(() => parseWindow('2026-12-28', '10:00', '09:00', NOW)).toThrow(/keyin/);
    expect(() => parseWindow('2026-12-27', '09:00', '14:00', NOW)).toThrow(/ötib/);
    expect(() => parseWindow('2026-13-01', '09:00', '10:00', NOW)).toThrow(/sana/);
    expect(() => parseWindow('2027-02-30', '09:00', '10:00', NOW)).toThrow(/sana/);
  });

  it('oldin — erta, oraliqda — ochiq, keyin — yopiq; vaqtsiz imtihon doim ochiq', () => {
    const w = parseWindow('2026-12-27', '16:00', '17:00', NOW);
    expect(windowState(NOW, w.startsAt, w.endsAt)).toBe('early');
    expect(windowState(new Date('2026-12-27T11:30:00Z'), w.startsAt, w.endsAt)).toBe('open');
    expect(windowState(new Date('2026-12-27T12:00:01Z'), w.startsAt, w.endsAt)).toBe('closed');
    expect(windowState(NOW, null, null)).toBe('open');
  });
});

describe('joy va xabar', () => {
  it('online yoki filial va xona', () => {
    expect(placeLabel('online', null, null)).toBe('Online');
    expect(placeLabel('offline', 'Shovot', '12')).toBe('Offline: Shovot filiali, 12-xona');
    expect(placeLabel('offline', 'Shovot', null)).toBe('Offline: Shovot filiali');
    expect(placeLabel('offline', 'Shovot', '12-xona')).toBe('Offline: Shovot filiali, 12-xona');
    expect(placeLabel('offline', 'Shovot', 'Katta zal')).toBe('Offline: Shovot filiali, Katta zal');
  });

  it('xabarda fan, vaqt va joy bor', () => {
    const w = parseWindow('2026-12-28', '09:00', '10:30', NOW);
    const text = examNoticeText('Ingliz tili', w.startsAt, w.endsAt, 'Online');
    expect(text).toContain('Ingliz tili');
    expect(text).toContain('28.12');
    expect(text).toContain('09:00–10:30');
    expect(text).toContain('Online');
    expect(text).toContain('jarima');
  });
});

describe('reyting', () => {
  it('o‘rtacha foiz bo‘yicha tartiblaydi, tenglar bir o‘rinda', () => {
    const rows = rankEmployees([
      { employeeId: 1, percents: [80, 90] },
      { employeeId: 2, percents: [95] },
      { employeeId: 3, percents: [85] },
      { employeeId: 4, percents: [] },
    ]);
    expect(rows).toEqual([
      { employeeId: 2, average: 95, exams: 1, rank: 1 },
      { employeeId: 1, average: 85, exams: 2, rank: 2 },
      { employeeId: 3, average: 85, exams: 1, rank: 2 },
    ]);
  });
});

describe('attemptDeadline: imtihonda qolgan vaqt', () => {
  const now = new Date('2026-12-28T10:00:00Z');
  it('varaqda vaqt yo‘q, imtihon 10:30 da yopiladi: chegara 10:30', () => {
    expect(attemptDeadline(now, null, new Date('2026-12-28T10:30:00Z'))?.toISOString()).toBe('2026-12-28T10:30:00.000Z');
  });
  it('varaq 20 daqiqa, imtihon 11:00 da yopiladi: chegara 10:20', () => {
    expect(attemptDeadline(now, 20, new Date('2026-12-28T11:00:00Z'))?.toISOString()).toBe('2026-12-28T10:20:00.000Z');
  });
  it('boshlash oralig‘i 10:15 da yopiladi, lekin 10:00 da boshlagan xodim varaqdagi to‘liq 60 daqiqani oladi', () => {
    expect(attemptDeadline(now, 60, new Date('2026-12-28T10:15:00Z'))?.toISOString()).toBe('2026-12-28T11:00:00.000Z');
  });
  it('faqat varaq vaqti (mashq): now + 30', () => {
    expect(attemptDeadline(now, 30, null)?.toISOString()).toBe('2026-12-28T10:30:00.000Z');
  });
  it('ikkalasi ham yo‘q: chegara yo‘q', () => {
    expect(attemptDeadline(now, null, null)).toBeNull();
  });
});
