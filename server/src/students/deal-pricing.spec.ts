import { describe, expect, it } from 'vitest';
import { discountAmount, lessonsLeftInMonth, LESSONS_PER_MONTH, perLessonPrice, quoteFirstMonth, validatePricing } from './deal-pricing.js';

describe('chegirma', () => {
  it('foizni so‘mga o‘giradi', () => {
    expect(discountAmount(450_000, 'percent', 10)).toBe(45_000);
    expect(discountAmount(450_000, 'percent', 12.5)).toBe(56_250);
  });
  it('so‘m chegirma o‘zgarishsiz, turi yo‘q bo‘lsa 0', () => {
    expect(discountAmount(450_000, 'sum', 50_000)).toBe(50_000);
    expect(discountAmount(450_000, null, 50_000)).toBe(0);
    expect(discountAmount(450_000, 'percent', 0)).toBe(0);
  });
});

describe('bitta dars narxi', () => {
  it('oylik narx 12,5 ga bo‘linadi', () => {
    expect(LESSONS_PER_MONTH).toBe(12.5);
    expect(perLessonPrice(500_000)).toBe(40_000);
  });
});

describe('birinchi oy taklifi', () => {
  // 1-dekabr 2026 seshanba: Du 4, Chor 5, Ju 4 ta, jami 13.
  it('Du-Chor-Ju bo‘yicha qolgan darslarni sanaydi', () => {
    expect(lessonsLeftInMonth('2026-12-01', [1, 3, 5])).toBe(13);
    expect(lessonsLeftInMonth('2026-12-16', [1, 3, 5])).toBe(7);
    expect(lessonsLeftInMonth('2026-12-31', [1, 3, 5])).toBe(0);
  });
  it('qolgan darslar × dars narxi, 1000 ga yaxlitlanadi va oylikdan oshmaydi', () => {
    expect(quoteFirstMonth(500_000, '2026-12-16', [1, 3, 5])).toEqual({ remaining: 7, perLesson: 40_000, suggested: 280_000 });
    expect(quoteFirstMonth(500_000, '2026-12-01', [1, 3, 5]).suggested).toBe(500_000);
  });
  it('oyning oxirida dars qolmasa taklif 0', () => {
    expect(quoteFirstMonth(500_000, '2026-12-31', [1, 3, 5]).suggested).toBe(0);
  });
});

describe('validatePricing', () => {
  const base = { price: 500_000, startDate: '2026-12-16', firstMonth: 280_000 };
  it('chegirmasiz kelishuvni qabul qiladi', () => {
    expect(validatePricing(base)).toMatchObject({ price: 500_000, discount: 0, monthly: 500_000, discountType: null, firstMonth: 280_000 });
  });
  it('foiz chegirmani so‘mga hisoblaydi', () => {
    expect(validatePricing({ ...base, discountType: 'percent', discountValue: 10, firstMonth: 100_000 })).toMatchObject({ discount: 50_000, monthly: 450_000, discountValue: 10 });
  });
  it('so‘m chegirma va birinchi oy chegirmali narxdan oshmasligi', () => {
    expect(validatePricing({ ...base, discountType: 'sum', discountValue: 100_000, firstMonth: 400_000 }).monthly).toBe(400_000);
    expect(() => validatePricing({ ...base, discountType: 'sum', discountValue: 100_000, firstMonth: 450_000 })).toThrow(/birinchi oy/i);
  });
  it('noto‘g‘ri qiymatlarni rad etadi', () => {
    expect(() => validatePricing({ ...base, price: 0 })).toThrow(/oylik narx/i);
    expect(() => validatePricing({ ...base, price: 12.5 })).toThrow();
    expect(() => validatePricing({ ...base, discountType: 'percent', discountValue: 101 })).toThrow(/100%/);
    expect(() => validatePricing({ ...base, discountType: 'sum', discountValue: 600_000 })).toThrow(/oylik narxdan/);
    expect(() => validatePricing({ ...base, discountType: 'sum', discountValue: -1 })).toThrow();
    expect(() => validatePricing({ ...base, discountType: 'weird', discountValue: 1 })).toThrow(/foiz yoki so‘m/);
    expect(() => validatePricing({ ...base, startDate: '2026-13-40' })).toThrow(/sana/i);
    expect(() => validatePricing({ ...base, startDate: undefined })).toThrow(/sana/i);
    expect(() => validatePricing({ ...base, firstMonth: -1 })).toThrow();
    expect(() => validatePricing({ ...base, firstMonth: undefined })).toThrow();
  });
  it('100% chegirma narxni 0 qiladi, shuning uchun rad etiladi', () => {
    expect(() => validatePricing({ ...base, discountType: 'percent', discountValue: 100, firstMonth: 0 })).toThrow(/0 dan katta/);
  });
});
