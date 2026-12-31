import { describe, expect, it } from 'vitest';
import { averagePercent, fixedPlanAmount, openPlanPeriods, planKpiAmount } from './kpi-plan.js';

describe('moliyachi plan KPI', () => {
  it('foizga mos kamayib boradi', () => {
    expect(planKpiAmount(1_000_000, 100)).toBe(1_000_000);
    expect(planKpiAmount(1_000_000, 50)).toBe(500_000);
    expect(planKpiAmount(1_000_000, 0)).toBe(0);
    expect(planKpiAmount(1_000_000, 33.3)).toBe(333_000);
    // Minimal foizdan kam bajarilsa KPI yo'q, chegaradan o'tgach oddiy hisob.
    expect(planKpiAmount(1_000_000, 59.9, 60)).toBe(0);
    // chegaradan keyin 0 dan boshlanadi, 100 % da to'liq
    expect(planKpiAmount(1_000_000, 60, 60)).toBe(0);
    expect(planKpiAmount(1_500_000, 90, 80)).toBe(750_000);
    expect(planKpiAmount(1_000_000, 100, 60)).toBe(1_000_000);
  });
  it('100 % dan oshganda ortiqcha bermaydi, manfiy foiz 0', () => {
    expect(planKpiAmount(1_000_000, 140)).toBe(1_000_000);
    expect(planKpiAmount(1_000_000, -5)).toBe(0);
    expect(planKpiAmount(0, 80)).toBe(0);
    expect(planKpiAmount(1_000_000, Number.NaN)).toBe(0);
  });
  it('dollarni kursga o‘giradi', () => {
    expect(fixedPlanAmount({ amount: 150, currency: 'USD', usdRate: 12_500 })).toBe(1_875_000);
    expect(fixedPlanAmount({ amount: 150, currency: 'USD', usdRate: 0 })).toBe(0);
    expect(fixedPlanAmount({ amount: 1_500_000, currency: 'UZS', usdRate: 0 })).toBe(1_500_000);
  });
  it('o‘tgan oy muddat ichida ochiq qoladi', () => {
    expect(openPlanPeriods('2027-02-10', 15)).toEqual(['2027-01', '2027-02']);
    expect(openPlanPeriods('2027-02-16', 15)).toEqual(['2027-02']);
    expect(openPlanPeriods('2027-01-03', 15)).toEqual(['2026-12', '2027-01']);
    expect(openPlanPeriods('2027-02-03', 0)).toEqual(['2027-02']);
  });
});

describe('averagePercent: bosh moliyachi — moliyachilar o‘rtacha foizi', () => {
  it('ikki moliyachining o‘rtachasi', () => {
    expect(averagePercent([90, 75])).toBe(82.5);
  });
  it('moliyachi bo‘lmasa yoki rejasi yo‘q bo‘lsa 0', () => {
    expect(averagePercent([])).toBe(0);
  });
  it('100 dan oshgani 100 deb, manfiy 0 deb olinadi', () => {
    expect(averagePercent([120, -10])).toBe(50);
  });
});
