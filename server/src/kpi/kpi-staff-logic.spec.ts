import { describe, expect, it } from 'vitest';
import { ACTIVATE_MIN, FILLED_COUNT, attendanceRate, canActivate, groupAwards, tenureMilestones } from './kpi-staff-logic.js';

describe('tenureMilestones', () => {
  it('3 oy to‘lmasa hech narsa yo‘q', () => {
    expect(tenureMilestones('2026-01-10', '2026-04-09')).toEqual([]);
  });
  it('3 oy, 6 oy, 1 yil bosqichlari', () => {
    expect(tenureMilestones('2026-01-10', '2026-04-10')).toEqual(['3m']);
    expect(tenureMilestones('2026-01-10', '2026-07-10')).toEqual(['3m', '6m']);
    expect(tenureMilestones('2025-01-10', '2026-01-10')).toEqual(['3m', '6m', '12m']);
  });
  it('oy oxiri: 30-noyabr + 3 oy = 28-fevral', () => {
    expect(tenureMilestones('2026-11-30', '2027-02-27')).toEqual([]);
    expect(tenureMilestones('2026-11-30', '2027-02-28')).toEqual(['3m']);
  });
});

describe('attendanceRate', () => {
  it('ish kuni rejasi yo‘q — null', () => {
    expect(attendanceRate([])).toBeNull();
    expect(attendanceRate([{ planned: 0, present: 0, paidLeave: 0 }])).toBeNull();
  });
  it('kelgan + haqli ta’til / reja, butun foiz', () => {
    expect(attendanceRate([{ planned: 20, present: 18, paidLeave: 1 }, { planned: 20, present: 17, paidLeave: 0 }])).toBe(90);
  });
});

describe('groupAwards', () => {
  it('20 ga yetgan vaqt bor — to‘ldi', () => {
    expect(FILLED_COUNT).toBe(20);
    expect(groupAwards({ filledAt: new Date('2026-12-26T10:00:00Z'), activatedAt: null, wasPending: false }).filled).toBe(true);
    expect(groupAwards({ filledAt: null, activatedAt: null, wasPending: false }).filled).toBe(false);
  });
  it('kutilayotgan guruh kamida 7 a’zo bilan ochiladi', () => {
    expect(ACTIVATE_MIN).toBe(7);
    expect(canActivate(7)).toBe(true);
    expect(canActivate(6)).toBe(false);
  });
  it('ochilgandan 7 kun ichida to‘lsa tez to‘ldirish (voqea vaqtiga qarab, tekshiruv vaqtiga emas)', () => {
    const at = new Date('2026-12-20T10:00:00Z');
    expect(groupAwards({ filledAt: new Date('2026-12-27T09:00:00Z'), activatedAt: at, wasPending: true }).fastFill).toBe(true);
    expect(groupAwards({ filledAt: new Date('2026-12-27T11:00:00Z'), activatedAt: at, wasPending: true }).fastFill).toBe(false);
    expect(groupAwards({ filledAt: new Date('2026-12-21T10:00:00Z'), activatedAt: at, wasPending: false }).fastFill).toBe(false);
  });
});
