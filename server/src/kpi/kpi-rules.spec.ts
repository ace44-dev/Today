import { describe, expect, it } from 'vitest';
import { levelAmount, resultKpiThousands } from './kpi-rules.js';

describe('resultKpiThousands', () => {
  it('so‘mni ming so‘mga yaxlitlaydi', () => {
    expect(resultKpiThousands(10000)).toBe(10);
    expect(resultKpiThousands(12500)).toBe(13);
    expect(resultKpiThousands(3000)).toBe(3);
  });
  it('0 yoki manfiy bo‘lsa 0', () => {
    expect(resultKpiThousands(0)).toBe(0);
    expect(resultKpiThousands(-5000)).toBe(0);
  });
});

describe('levelAmount', () => {
  const levels = [{ label: 'B1', amount: 8000 }, { label: '6.5', amount: 14000 }];
  it('darajani harf farqisiz topadi', () => {
    expect(levelAmount(levels, ' b1 ')).toBe(8000);
    expect(levelAmount(levels, '6.5')).toBe(14000);
  });
  it('ro‘yxatda bo‘lmasa null', () => {
    expect(levelAmount(levels, 'C2')).toBeNull();
    expect(levelAmount([], 'B1')).toBeNull();
  });
});
