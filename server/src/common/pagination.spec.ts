import { describe, expect, it } from 'vitest';
import { likeTerm, paginateArray, parsePage, toPaged, WhereBuilder } from './pagination.js';

describe('parsePage', () => {
  it('returns null without ?page= (legacy array responses stay)', () => {
    expect(parsePage()).toBeNull();
    expect(parsePage('')).toBeNull();
  });
  it('applies defaults and clamps', () => {
    expect(parsePage('1')).toEqual({ page: 1, pageSize: 20, offset: 0 });
    expect(parsePage('3', '10')).toEqual({ page: 3, pageSize: 10, offset: 20 });
    expect(parsePage('0', '9999')).toEqual({ page: 1, pageSize: 100, offset: 0 });
    expect(parsePage('abc', '-5')).toEqual({ page: 1, pageSize: 20, offset: 0 });
  });
});

describe('likeTerm', () => {
  it('lowercases, trims and escapes LIKE wildcards', () => {
    expect(likeTerm('  Ali  ')).toBe('%ali%');
    expect(likeTerm('50%_x')).toBe('%50\\%\\_x%');
    expect(likeTerm('   ')).toBeNull();
    expect(likeTerm(undefined)).toBeNull();
  });
});

describe('WhereBuilder', () => {
  it('numbers placeholders, reuses one value and skips empty values', () => {
    const where = new WhereBuilder()
      .add((p) => `(a LIKE ${p} OR b LIKE ${p})`, '%x%')
      .add((p) => `c = ${p}`, undefined)
      .add((p) => `d = ${p}`, 5)
      .raw('e IS NOT NULL');
    expect(where.sql).toBe('WHERE (a LIKE $1 OR b LIKE $1) AND d = $2 AND e IS NOT NULL');
    expect(where.params).toEqual(['%x%', 5]);
    expect(new WhereBuilder().sql).toBe('');
  });
});

describe('paging helpers', () => {
  it('slices arrays and reports the filtered total', () => {
    const page = paginateArray([1, 2, 3, 4, 5], { page: 2, pageSize: 2, offset: 2 });
    expect(page).toEqual({ items: [3, 4], total: 5, page: 2, pageSize: 2 });
    expect(toPaged([], 0, { page: 1, pageSize: 20, offset: 0 }).total).toBe(0);
  });
});
