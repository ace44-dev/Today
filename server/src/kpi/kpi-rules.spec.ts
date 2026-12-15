import { describe, expect, it } from 'vitest';
import { resultKpiThousands } from './kpi-rules.js';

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
