import { describe, expect, it } from 'vitest';

import { elapsedRatio, fineItems, monthParts } from './my-month-logic.js';

describe('fineItems: jarima sabablari', () => {
  it('hr_payroll ustunlarini sabab va son bilan chiqaradi, 0 larni tashlaydi', () => {
    const items = fineItems(
      { late_deduction: 30000, late_times: 3, late_min: 45, absent_deduction: 100000, absent_days: 1, exam_fine: 0, break_fine: 5000, break_late_min: 12 },
      [], [],
    );
    expect(items).toEqual([
      { label: 'Kelmagan kunlar (1 kun)', amount: 100000 },
      { label: 'Kech qoliş (3 marta, 45 daq.)', amount: 30000 },
      { label: 'Tanaffusdan kech qaytiş (12 daq.)', amount: 5000 },
    ]);
  });

  it('qölda yozilgan jarima va KPI dan olib qöyilganni qöşadi, mukofotni emas', () => {
    const items = fineItems(null,
      [{ kind: 'deduction', amount: 20000, note: 'Kassada kamomad' }, { kind: 'bonus', amount: 50000, note: 'Yaxşi iş' }, { kind: 'deduction', amount: 10000, note: null }],
      [{ label: 'Notöğri anketa', amount: 15000 }]);
    expect(items).toEqual([
      { label: 'Kassada kamomad', amount: 20000 },
      { label: 'KPI dan olib qöyildi: Notöğri anketa', amount: 15000 },
      { label: 'Qölda yozilgan jarima', amount: 10000 },
    ]);
  });
});

describe('monthParts: 5 ta raqam bir-biriga mos', () => {
  it('Oylik + KPI − Jarima − Avans − boşqa uşlanmalar = Amaldagi pul', () => {
    // base 3 mln, jarima 130 ming, qölda +50 ming mukofot va −20 ming jarima, KPI 200 ming (15 ming olib qöyilgan)
    const p = monthParts({
      base: 3_000_000, lessonPay: 0, salary: 2_900_000, fines: 130_000, kpi: 185_000, kpiPenalty: 15_000,
      bonusAdj: 50_000, deductionAdj: 20_000, loan: 100_000, advance: 500_000, paid: 500_000, remaining: 2_485_000,
    });
    expect(p).toEqual({ pay: 3_000_000, kpi: 250_000, fines: 165_000, advance: 500_000, other: 100_000, earned: 3_000_000, current: 2_485_000 });
    expect(p.pay + p.kpi - p.fines - p.advance - p.other).toBe(p.current);
  });

  it('oylikdan berilgan pul ham "boşqa" ga tuşadi', () => {
    const p = monthParts({ base: 0, lessonPay: 800_000, salary: 0, fines: 0, kpi: 0, kpiPenalty: 0, bonusAdj: 0, deductionAdj: 0, loan: 0, advance: 0, paid: 300_000, remaining: 500_000 });
    expect(p).toEqual({ pay: 800_000, kpi: 0, fines: 0, advance: 0, other: 300_000, earned: 800_000, current: 500_000 });
  });
});

describe('Amaldagi pul kunlar böyiça (rahbar formulasi)', () => {
  it('oy davomida: oylikning öta boşlagan kunlar qismi + KPI − jarima − avans', () => {
    // 2,5 mln, 31 kunlik oyning 14-kuni, KPI 150 ming, jarima 55 ming, avans 1,5 mln
    const p = monthParts({
      base: 2_500_000, lessonPay: 0, salary: 2_445_000, fines: 55_000, kpi: 150_000, kpiPenalty: 0,
      bonusAdj: 0, deductionAdj: 0, loan: 0, advance: 1_500_000, paid: 1_500_000, remaining: 1_095_000,
    }, 14 / 31);
    expect(p.pay).toBe(2_500_000);
    expect(p.earned).toBe(1_129_032);
    expect(p.current).toBe(1_129_032 + 150_000 - 55_000 - 1_500_000);
  });

  it('oy tugagan bölsa: tölig oylik', () => {
    const p = monthParts({
      base: 2_500_000, lessonPay: 300_000, salary: 2_500_000, fines: 0, kpi: 0, kpiPenalty: 0,
      bonusAdj: 0, deductionAdj: 0, loan: 0, advance: 0, paid: 0, remaining: 2_800_000,
    }, 1);
    expect(p.earned).toBe(2_800_000);
    expect(p.current).toBe(2_800_000);
  });

  it('dars puli kunlarga bölinmaydi: u allaqaçon ötilgan darslardan hisoblangan', () => {
    const p = monthParts({
      base: 0, lessonPay: 900_000, salary: 0, fines: 0, kpi: 0, kpiPenalty: 0,
      bonusAdj: 0, deductionAdj: 0, loan: 0, advance: 0, paid: 0, remaining: 900_000,
    }, 0.5);
    expect(p.earned).toBe(900_000);
  });
});

describe('elapsedRatio', () => {
  it('joriy oyda bugungi kun / oy kunlari, ötgan oyda 1, kelgusida 0', () => {
    expect(elapsedRatio('2026-12', '2026-12-14')).toBeCloseTo(14 / 31);
    expect(elapsedRatio('2026-11', '2026-12-14')).toBe(1);
    expect(elapsedRatio('2027-01', '2026-12-14')).toBe(0);
    expect(elapsedRatio('2026-02', '2026-02-28')).toBe(1);
  });
});
