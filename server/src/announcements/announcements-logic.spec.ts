import { describe, expect, it } from 'vitest';
import { canDelete, resolveTarget } from './announcements-logic.js';

describe("e'lon qoidalari", () => {
  it('superadmin hamma filialga yoki bitta filialga, hamma auditoriyaga yuboradi', () => {
    expect(resolveTarget({ role: 'superadmin', filialId: null }, { audience: 'all' })).toEqual({ audience: 'all', filialId: null, roles: null });
    expect(resolveTarget({ role: 'superadmin', filialId: null }, { audience: 'students', filialId: 2, roles: ['teacher'] }))
      .toEqual({ audience: 'students', filialId: 2, roles: null });
  });

  it('bosh menejer (markaziy rol) ham hamma filialga yoki bitta filialga yuboradi', () => {
    expect(resolveTarget({ role: 'head_manager', filialId: null }, { audience: 'all' })).toEqual({ audience: 'all', filialId: null, roles: null });
    expect(resolveTarget({ role: 'head_manager', filialId: null }, { audience: 'students', filialId: 1 })).toEqual({ audience: 'students', filialId: 1, roles: null });
  });

  it('HR faqat xodimlarga yuboradi', () => {
    expect(resolveTarget({ role: 'hr', filialId: null }, { audience: 'staff', filialId: 1 })).toEqual({ audience: 'staff', filialId: 1, roles: null });
    expect(() => resolveTarget({ role: 'hr', filialId: null }, { audience: 'students' })).toThrow(/xodim/);
  });

  it('boshqa rollar e’lon yubora olmaydi', () => {
    expect(() => resolveTarget({ role: 'manager', filialId: 2 }, { audience: 'staff' })).toThrow();
    expect(() => resolveTarget({ role: 'teacher', filialId: 2 }, { audience: 'students' })).toThrow();
  });

  it('rollar ro‘yxati tozalanadi: takror va noma’lum rol olib tashlanmaydi, xato beradi; bo‘sh ro‘yxat = hamma xodim', () => {
    expect(resolveTarget({ role: 'superadmin', filialId: null }, { audience: 'staff', roles: ['teacher', 'teacher', 'sales'] }).roles)
      .toEqual(['teacher', 'sales']);
    expect(resolveTarget({ role: 'superadmin', filialId: null }, { audience: 'staff', roles: [] }).roles).toBeNull();
    expect(() => resolveTarget({ role: 'superadmin', filialId: null }, { audience: 'staff', roles: ['tablet'] })).toThrow(/rol/);
  });

  it('o‘chirish: muallif yoki superadmin', () => {
    expect(canDelete({ id: 5, role: 'head_manager' }, { createdBy: 5 })).toBe(true);
    expect(canDelete({ id: 6, role: 'head_manager' }, { createdBy: 5 })).toBe(false);
    expect(canDelete({ id: 1, role: 'superadmin' }, { createdBy: 5 })).toBe(true);
  });
});
