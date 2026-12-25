import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SETTINGS, addMonths, attendanceValue, computeScore, creditLimit, deduction, disciplineValue, dueFor, eligibility, installmentPlan, kpiValue, minMonthsFor, tenureValue,
} from './credit-logic.js';

describe('credit score and limit', () => {
  it('scores only the components that have data, weighted', () => {
    const { score, parts } = computeScore([
      { key: 'tenure', value: 1, detail: '' },
      { key: 'discipline', value: 0.5, detail: '' },
      { key: 'attendance', value: null, detail: 'ma’lumot yöq' },
    ], DEFAULT_SETTINGS.weights);
    // (30*1 + 25*0.5) / (30 + 25) = 0.7727 → 77
    expect(score).toBe(77);
    expect(parts).toHaveLength(3);
    expect(computeScore([{ key: 'kpi', value: null, detail: '' }], DEFAULT_SETTINGS.weights).score).toBeNull();
  });

  it('turns metrics into 0..1 values', () => {
    expect(tenureValue(6)).toBe(0.5);
    expect(tenureValue(30)).toBe(1);
    expect(disciplineValue(0, 4_000_000)).toBe(1);
    expect(disciplineValue(2_000_000, 4_000_000)).toBe(0);
    expect(attendanceValue(0, 0)).toBe(1);
    expect(attendanceValue(2, 120)).toBeCloseTo(0.7);
    expect(attendanceValue(20, 0)).toBe(0);
    expect(kpiValue(-5, 1_000_000)).toBe(0);
    expect(kpiValue(100_000, 1_000_000)).toBe(1);
  });

  it('limits by basis x multiplier x score, rounded down to 10 000', () => {
    expect(creditLimit(3_000_000, 3, 80)).toBe(7_200_000);
    expect(creditLimit(1_234_567, 3, 77)).toBe(2_850_000);
  });

  it('explains why a user cannot take credit', () => {
    const base = { role: 'teacher', active: true, settings: DEFAULT_SETTINGS, tenureMonths: 8, basis: 3_000_000, score: 80, openLoan: false };
    expect(eligibility(base)).toEqual({ eligible: true, reasons: [] });
    expect(eligibility({ ...base, role: 'publisher' }).eligible).toBe(false);
    expect(eligibility({ ...base, role: 'yurist' }).eligible).toBe(false);
    expect(eligibility({ ...base, role: 'branch' }).eligible).toBe(false);
    expect(eligibility({ ...base, tenureMonths: 1 }).reasons.join(' ')).toContain('Kamida 3 oy');
    expect(eligibility({ ...base, score: 40 }).reasons.join(' ')).toContain('kamida 50');
    expect(eligibility({ ...base, openLoan: true }).eligible).toBe(false);
    expect(eligibility({ ...base, basis: 0 }).eligible).toBe(false);
  });
});

describe('credit repayment schedule', () => {
  it('splits into rounded installments with the remainder last', () => {
    expect(installmentPlan(1_000_000, 3)).toEqual([334_000, 334_000, 332_000]);
    expect(installmentPlan(600_000, 6)).toEqual([100_000, 100_000, 100_000, 100_000, 100_000, 100_000]);
    expect(installmentPlan(5_000, 6).reduce((a, b) => a + b, 0)).toBe(5_000);
  });

  it('finds the shortest term keeping installments within half of the basis', () => {
    expect(minMonthsFor(1_000_000, 3_000_000, 6)).toBe(1);
    expect(minMonthsFor(4_000_000, 3_000_000, 6)).toBe(3);
    expect(minMonthsFor(30_000_000, 3_000_000, 6)).toBeNull();
  });

  it('computes what is due in a month, carrying unpaid parts forward', () => {
    const loan = { amount: 900_000, months: 3, firstMonth: '2027-02' };
    expect(dueFor(loan, '2027-01', 0)).toBe(0);
    expect(dueFor(loan, '2027-02', 0)).toBe(300_000);
    expect(dueFor(loan, '2027-03', 300_000)).toBe(300_000);
    // Fevralda 100 000 ushlandi, 200 000 yetmadi → mart oyida 500 000 (200 000 qarz + 300 000 bo'lak)
    expect(dueFor(loan, '2027-03', 100_000)).toBe(500_000);
    // Jadval tugagach ham qolgan qarz ushlanaveradi
    expect(dueFor(loan, '2027-08', 600_000)).toBe(300_000);
    expect(dueFor(loan, '2027-08', 900_000)).toBe(0);
  });

  it('never deducts more than the gross pay', () => {
    expect(deduction(300_000, 1_000_000)).toBe(300_000);
    expect(deduction(300_000, 100_000)).toBe(100_000);
    expect(deduction(300_000, 0)).toBe(0);
    expect(addMonths('2026-12', 1)).toBe('2027-01');
    expect(addMonths('2027-01', -3)).toBe('2026-10');
  });
});
