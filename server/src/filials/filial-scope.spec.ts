import { describe, expect, it } from 'vitest';
import { buildScope, isCentralRole, isFilialRole, isMultiFilialRole } from './filial-scope.js';

describe('buildScope', () => {
  it('sarlavhasiz hamma ruxsat etilgan filialni beradi', () => {
    expect(buildScope([1, 2], undefined)).toEqual({ ids: [1, 2], allowed: [1, 2], all: true, writeId: null });
    expect(buildScope([1, 2], 'all').writeId).toBeNull();
  });

  it('bitta filial tanlansa faqat shuni beradi va yozuv shu filialga yoziladi', () => {
    expect(buildScope([1, 2], '2')).toEqual({ ids: [2], allowed: [1, 2], all: false, writeId: 2 });
  });

  it('bitta filialli xodimda yozuv doim shu filialga yoziladi', () => {
    expect(buildScope([3], undefined).writeId).toBe(3);
    expect(buildScope([3], 'all').writeId).toBe(3);
  });

  it('ruxsat etilmagan yoki noto‘g‘ri filialni rad etadi', () => {
    expect(() => buildScope([1], '2')).toThrow();
    expect(() => buildScope([1], 'abc')).toThrow();
    expect(() => buildScope([1], '1.5')).toThrow();
  });
});

describe('rol guruhlari', () => {
  it('markaziy, filialga bog‘liq va ko‘p filialli rollarni ajratadi', () => {
    expect(isCentralRole('superadmin')).toBe(true);
    expect(isCentralRole('manager')).toBe(false);
    expect(isCentralRole('head_manager')).toBe(false);
    expect(isCentralRole('chief_accountant')).toBe(false);
    expect(isFilialRole('head_manager')).toBe(true);
    expect(isFilialRole('chief_accountant')).toBe(true);
    expect(isFilialRole('manager')).toBe(true);
    expect(isFilialRole('warehouse')).toBe(false);
    expect(isMultiFilialRole('yurist')).toBe(true);
    expect(isMultiFilialRole('manager')).toBe(false);
  });
});
