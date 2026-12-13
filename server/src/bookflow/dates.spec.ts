import { describe, expect, it } from 'vitest';
import { isRealDate } from './bookflow.service.js';

describe('isRealDate', () => {
  it('haqiqiy sanani qabul qiladi', () => {
    expect(isRealDate('2026-12-13')).toBe(true);
    expect(isRealDate('2028-02-29')).toBe(true);
  });
  it('mavjud bo‘lmagan sanani rad etadi', () => {
    expect(isRealDate('2026-02-31')).toBe(false);
    expect(isRealDate('2027-02-29')).toBe(false);
    expect(isRealDate('2026-13-01')).toBe(false);
    expect(isRealDate('abc')).toBe(false);
  });
});
