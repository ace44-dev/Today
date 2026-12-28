import { describe, expect, it } from 'vitest';
import { allocatePayments, feeForPeriod, isPeriod, payStatus, periodIndex, shareAmount } from './teacher-share.js';

describe('teacher share', () => {
  it('takes the percent of the agreed fee, rounded to a whole som', () => {
    expect(shareAmount(450_000, 40)).toBe(180_000);
    expect(shareAmount(450_000, 50)).toBe(225_000);
    expect(shareAmount(333_333, 40)).toBe(133_333);
    expect(shareAmount(450_000, 0)).toBe(0);
  });

  it('counts nothing before the join month, the agreed first-month sum in it, the full fee after', () => {
    const input = { joinedPeriod: '2026-12', monthlyFee: 450_000, firstMonthFee: 225_000 };
    expect(feeForPeriod(input, '2026-11')).toBe(0);
    expect(feeForPeriod(input, '2026-12')).toBe(225_000);
    expect(feeForPeriod(input, '2027-01')).toBe(450_000);
    expect(feeForPeriod({ ...input, firstMonthFee: null }, '2026-12')).toBe(450_000);
  });

  it('orders months across a year boundary', () => {
    expect(periodIndex('2027-01')).toBe(periodIndex('2026-12') + 1);
    expect(isPeriod('2026-12')).toBe(true);
    expect(isPeriod('2026-13')).toBe(false);
    expect(isPeriod('2026-1')).toBe(false);
    expect(isPeriod(undefined)).toBe(false);
  });

  it('marks paid, partial and unpaid', () => {
    expect(payStatus(450_000, 450_000)).toBe('paid');
    expect(payStatus(500_000, 450_000)).toBe('paid');
    expect(payStatus(100_000, 450_000)).toBe('partial');
    expect(payStatus(0, 450_000)).toBe('unpaid');
    expect(payStatus(0, 0)).toBe('paid');
  });

  it('puts a group payment on its group and spreads the rest over open groups in order', () => {
    const groups = [{ groupId: 1, expected: 400 }, { groupId: 2, expected: 300 }];
    const result = allocatePayments(groups, [{ groupId: 2, amount: 300 }, { groupId: null, amount: 400 }]);
    expect(result.get(2)).toBe(300);
    expect(result.get(1)).toBe(400);
    // Ortiqcha pul birinchi guruhga yoziladi: jami yo'qolmaydi
    const extra = allocatePayments(groups, [{ groupId: null, amount: 800 }]);
    expect(extra.get(1)! + extra.get(2)!).toBe(800);
    expect(extra.get(1)).toBe(500);
  });

  it('is empty for a student without groups', () => {
    expect(allocatePayments([], [{ groupId: null, amount: 100 }]).size).toBe(0);
  });
});

describe('feeForPeriod: 2+6 ga o‘tgan o‘quvchi', () => {
  const base = { joinedPeriod: '2026-09', monthlyFee: 500000, firstMonthFee: null };
  it('o‘tgan oyigacha oddiy narx hisoblanadi (o‘tgan oy ham)', () => {
    expect(feeForPeriod({ ...base, projectPeriod: '2026-12' }, '2026-11')).toBe(500000);
    expect(feeForPeriod({ ...base, projectPeriod: '2026-12' }, '2026-12')).toBe(500000);
  });
  it('o‘tgan oyidan keyin oddiy narx yo‘q: pulni 2+6 hisoblaydi', () => {
    expect(feeForPeriod({ ...base, projectPeriod: '2026-12' }, '2027-01')).toBe(0);
  });
  it('2+6 ga o‘tmagan o‘quvchida o‘zgarish yo‘q', () => {
    expect(feeForPeriod({ ...base, projectPeriod: null }, '2027-01')).toBe(500000);
  });
});

describe('feeForPeriod: 2+6 dan chiqib oddiy kursga qaytgan o‘quvchi', () => {
  const base = { joinedPeriod: '2026-09', monthlyFee: 500000, firstMonthFee: null, projectPeriod: '2026-10', projectEndPeriod: '2027-02' };
  it('loyihada bo‘lgan oylarda oddiy narx yo‘q', () => {
    expect(feeForPeriod(base, '2026-11')).toBe(0);
    expect(feeForPeriod(base, '2027-01')).toBe(0);
  });
  it('chiqqan oyidan boshlab oddiy narx qayta hisoblanadi', () => {
    expect(feeForPeriod(base, '2027-02')).toBe(500000);
    expect(feeForPeriod(base, '2027-03')).toBe(500000);
  });
});

describe('feeForPeriod: guruhga qo‘shilgan kunidan 2+6 da (projectFromStart)', () => {
  const base = { joinedPeriod: '2026-12', monthlyFee: 500000, firstMonthFee: null, projectPeriod: '2026-12', projectFromStart: true };
  it('qo‘shilgan oyi ham oddiy kurs emas', () => {
    expect(feeForPeriod(base, '2026-12')).toBe(0);
    expect(feeForPeriod(base, '2027-01')).toBe(0);
  });
  it('loyihadan chiqib qaytgach oddiy narx hisoblanadi', () => {
    expect(feeForPeriod({ ...base, projectEndPeriod: '2027-03' }, '2027-03')).toBe(500000);
  });
});
