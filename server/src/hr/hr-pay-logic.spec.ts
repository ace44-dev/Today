import { describe, expect, it } from 'vitest';
import { canAccrue, canStartRound, netFirstMonth, resolvePay } from './hr-pay-logic.js';

describe('resolvePay', () => {
  const global = { probationDays: 7, probationDailyPay: 50000, passPercent: 80, monthlySalary: null };
  it('xodim qatlami lavozimni va umumiyni bosadi', () => {
    const r = resolvePay({ global, position: { monthlySalary: 3_000_000, probationDays: 5 }, employee: { monthlySalary: 4_000_000 } });
    expect(r.monthlySalary).toEqual({ value: 4_000_000, source: 'employee' });
    expect(r.probationDays).toEqual({ value: 5, source: 'position' });
    expect(r.probationDailyPay).toEqual({ value: 50000, source: 'global' });
  });
  it('hech qayerda yo\'q bo\'lsa null va manba yo\'q', () => {
    expect(resolvePay({ global }).monthlySalary).toEqual({ value: null, source: null });
  });
  it('0 qiymat bo\'sh hisoblanmaydi', () => {
    expect(resolvePay({ global, employee: { probationDailyPay: 0 } }).probationDailyPay).toEqual({ value: 0, source: 'employee' });
  });
});

describe('canAccrue / canStartRound / netFirstMonth', () => {
  it('limit to\'lgach to\'lov yozilmaydi', () => {
    expect(canAccrue({ active: true, paidDays: 6, days: 7 })).toBe(true);
    expect(canAccrue({ active: true, paidDays: 7, days: 7 })).toBe(false);
    expect(canAccrue({ active: false, paidDays: 0, days: 7 })).toBe(false);
  });
  it('qayta urinish chegarasi', () => {
    expect(canStartRound({ rounds: 0, maxRetries: 2 })).toBe(true);
    expect(canStartRound({ rounds: 2, maxRetries: 2 })).toBe(true);
    expect(canStartRound({ rounds: 3, maxRetries: 2 })).toBe(false);
  });
  it('avans oylikdan ko\'p bo\'lsa yetishmovchilik qoladi', () => {
    expect(netFirstMonth({ monthly: 3_000_000, advance: 350_000 })).toEqual({ net: 2_650_000, shortfall: 0 });
    expect(netFirstMonth({ monthly: 300_000, advance: 350_000 })).toEqual({ net: 0, shortfall: 50_000 });
  });
});
