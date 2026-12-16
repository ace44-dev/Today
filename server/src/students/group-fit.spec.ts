import { describe, expect, it } from 'vitest';
import { rankGroups, type GroupCandidate } from './group-fit.js';

const g = (id: number, level: number, unitsDone: number | null, extra: Partial<GroupCandidate> = {}): GroupCandidate =>
  ({ id, name: `G${id}`, subject: 'Ingliz tili', level, capacity: 15, memberCount: 5, unitsDone, unitsTotal: 20, ...extra });

describe('guruh tanlaş', () => {
  it('öz darajasi: kam ötilgan guruh tepada (8 mavzu 10 mavzudan oldin)', () => {
    const result = rankGroups([g(1, 2, 10, { unitsTotal: 40 }), g(2, 2, 8, { unitsTotal: 40 })], 2);
    expect(result.map((x) => x.id)).toEqual([2, 1]);
    expect(result.every((x) => !x.nearest && x.warning === null)).toBe(true);
  });
  it('mos guruh yöq: yaqin darajalar çiqadi va belgilanadi', () => {
    const result = rankGroups([g(1, 3, 2), g(2, 1, 1), g(3, 4, 0)], 2);
    expect(result.map((x) => x.id)).toEqual([2, 1]);
    expect(result.every((x) => x.nearest)).toBe(true);
  });
  it('rejaning katta qismi ötilgan: ogohlantiriş bor, yaqin guruh ham körsatiladi', () => {
    const result = rankGroups([g(1, 2, 6), g(2, 1, 1)], 2);
    expect(result[0]).toMatchObject({ id: 1, progress: 0.3 });
    expect(result[0].warning).toContain('30%');
    expect(result.map((x) => x.id)).toEqual([1, 2]);
  });
  it('tölgan guruh va reja yöq guruh', () => {
    const result = rankGroups([g(1, 2, 3, { memberCount: 15 }), g(2, 2, null, { unitsTotal: 0 })], 2);
    expect(result.map((x) => x.id)).toEqual([2]);
    expect(result[0].progress).toBeNull();
  });
});
