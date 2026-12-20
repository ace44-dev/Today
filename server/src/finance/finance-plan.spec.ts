import { describe, expect, it } from 'vitest';
import { planStats } from './finance-plan.js';

describe('planStats', () => {
  it('foiz, mukofot va qoldiqni hisoblaydi', () => {
    const s = planStats({ plan: 2_000_000, bonus: 400_000, collected: 500_000 });
    expect(s.pct).toBeCloseTo(25);
    expect(s.bonusAmount).toBe(100_000);
    expect(s.remaining).toBe(1_500_000);
  });

  it('reja 0 bo\'lsa foiz va mukofot 0', () => {
    expect(planStats({ plan: 0, bonus: 400_000, collected: 1_000_000 })).toEqual({ pct: 0, bonusAmount: 0, remaining: 0 });
  });

  it('reja oshib bajarilsa mukofot ham oshadi, qoldiq 0', () => {
    const s = planStats({ plan: 1_000_000, bonus: 400_000, collected: 1_500_000 });
    expect(s.pct).toBeCloseTo(150);
    expect(s.bonusAmount).toBe(600_000);
    expect(s.remaining).toBe(0);
  });

  it('mukofotni butun so\'mga yaxlitlaydi', () => {
    expect(planStats({ plan: 3_000_000, bonus: 100_000, collected: 1_000_000 }).bonusAmount).toBe(33_333);
  });
});
