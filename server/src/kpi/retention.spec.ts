import { describe, expect, it } from 'vitest';
import { classifyStudent, isKpiCancelled, previousPeriod, retentionPassed, retentionPercent } from './retention.js';

describe('retention', () => {
  it('computes the retained share', () => {
    expect(retentionPercent({ total: 100, left: 5, unpaid: 5, retained: 90 })).toBe(90);
    expect(retentionPercent({ total: 3, left: 1, unpaid: 0, retained: 2 })).toBe(66.7);
    expect(retentionPercent({ total: 0, left: 0, unpaid: 0, retained: 0 })).toBeNull();
  });

  it('passes at 90% and above only', () => {
    expect(retentionPassed(90)).toBe(true);
    expect(retentionPassed(95.5)).toBe(true);
    expect(retentionPassed(89.9)).toBe(false);
    expect(retentionPassed(null)).toBe(false);
  });

  it('classifies students', () => {
    expect(classifyStudent({ leftInPeriod: true, stillEnrolled: false, required: 0, paid: 0 })).toBe('left');
    expect(classifyStudent({ leftInPeriod: false, stillEnrolled: true, required: 600000, paid: 600000 })).toBe('retained');
    expect(classifyStudent({ leftInPeriod: false, stillEnrolled: true, required: 600000, paid: 300000 })).toBe('unpaid');
    expect(classifyStudent({ leftInPeriod: false, stillEnrolled: true, required: 0, paid: 0 })).toBe('retained');
    expect(classifyStudent({ leftInPeriod: false, stillEnrolled: false, required: 0, paid: 0 })).toBe('retained');
  });

  it('cancels the month KPI only for closed months that missed the threshold', () => {
    expect(isKpiCancelled({ closed: true, total: 10, passed: false })).toBe(true);
    expect(isKpiCancelled({ closed: true, total: 10, passed: true })).toBe(false);
    expect(isKpiCancelled({ closed: false, total: 10, passed: false })).toBe(false);
    expect(isKpiCancelled({ closed: true, total: 0, passed: false })).toBe(false);
  });

  it('steps back a period across years', () => {
    expect(previousPeriod('2027-01')).toBe('2026-12');
    expect(previousPeriod('2026-12')).toBe('2026-11');
  });
});
