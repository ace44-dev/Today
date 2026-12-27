import {
  DEFAULT_SETTINGS, addMonths, advanceCriteria, advanceLimit, deduction, dueFor, eligibility, installmentPlan, minMonthsFor,
} from './credit-logic.js';

describe('advance criteria and limit', () => {
  const crit = (over: Partial<Parameters<typeof advanceCriteria>[0]> = {}) => advanceCriteria({
    tenureMonths: 8, fines3m: 0, kpi3m: 50_000, basis: 3_000_000, settings: DEFAULT_SETTINGS, ...over,
  });

  it('checks tenure, fines against a share of the salary, and KPI', () => {
    expect(crit().map((c) => [c.key, c.ok])).toEqual([['tenure', true], ['fines', true], ['kpi', true]]);
    expect(crit({ tenureMonths: 2 }).find((c) => c.key === 'tenure')?.ok).toBe(false);
    // 20% of 3 000 000 = 600 000: equal passes, more fails
    expect(crit({ fines3m: 600_000 }).find((c) => c.key === 'fines')?.ok).toBe(true);
    expect(crit({ fines3m: 600_001 }).find((c) => c.key === 'fines')?.ok).toBe(false);
    expect(crit({ kpi3m: -1 }).find((c) => c.key === 'kpi')?.ok).toBe(false);
  });

  it('skips KPI for roles without KPI', () => {
    expect(crit({ kpi3m: null }).find((c) => c.key === 'kpi')?.ok).toBeNull();
  });

  it('limits by basis x multiplier, rounded down to 10 000', () => {
    expect(advanceLimit(3_000_000, 3)).toBe(9_000_000);
    expect(advanceLimit(1_234_567, 2.5)).toBe(3_080_000);
  });

  it('explains why a user cannot request', () => {
    const base = { role: 'teacher', active: true, settings: DEFAULT_SETTINGS, basis: 3_000_000, criteria: crit(), openLoan: false };
    expect(eligibility(base)).toEqual({ eligible: true, reasons: [] });
    expect(eligibility({ ...base, role: 'publisher' }).eligible).toBe(false);
    expect(eligibility({ ...base, role: 'branch' }).eligible).toBe(false);
    expect(eligibility({ ...base, criteria: crit({ tenureMonths: 1 }) }).reasons.join(' ')).toContain('Kamida 3 oy');
    expect(eligibility({ ...base, criteria: crit({ fines3m: 900_000 }) }).reasons.join(' ')).toContain('jarima');
    expect(eligibility({ ...base, criteria: crit({ kpi3m: null }) }).eligible).toBe(true);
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
