import { describe, expect, it } from 'vitest';
import { suggestFirstMonthFee } from './first-month.js';

describe('birinchi oy taklifi', () => {
  it('jadval bo‘yicha: Du-Chor-Ju (dekabr 2026), 14-dekabrdan', () => {
    // dekabr 2026: dushanba 7,14,21,28; chorshanba 2,9,16,23,30; juma 4,11,18,25 = 13 dars, 14 dan keyin 8 ta
    const result = suggestFirstMonthFee({ monthlyFee: 450000, startDate: '2026-12-14', weekdays: [1, 3, 5] });
    expect(result).toEqual({ amount: 277000, remaining: 8, total: 13, basis: 'lessons' });
  });
  it('oyning birinchi kuni to‘liq narx', () => {
    expect(suggestFirstMonthFee({ monthlyFee: 600000, startDate: '2026-12-01', weekdays: [2, 4] }).amount).toBe(600000);
  });
  it('jadval bo‘lmasa kalendar kunlari', () => {
    const result = suggestFirstMonthFee({ monthlyFee: 310000, startDate: '2026-12-16', weekdays: [] });
    expect(result).toEqual({ amount: 160000, remaining: 16, total: 31, basis: 'days' });
  });
  it('oxirgi kun va noto‘g‘ri hafta kunlari', () => {
    const result = suggestFirstMonthFee({ monthlyFee: 300000, startDate: '2026-12-31', weekdays: [9, -1] });
    expect(result.remaining).toBe(1);
    expect(result.basis).toBe('days');
  });
});
