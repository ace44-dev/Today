import { describe, expect, it } from 'vitest';
import { ROLE_TARGETS, TRANSITIONS } from './books.service.js';

describe('buyurtma holatini kim o‘zgartiradi', () => {
  it('nashriyot "yetkazildi"ni o‘zi belgilay olmaydi', () => {
    expect(ROLE_TARGETS.publisher).not.toContain('delivered');
    expect(ROLE_TARGETS.publisher).toContain('delivering');
  });

  it('qabul qilgan tomon (markaz) yetkazilganini tasdiqlaydi', () => {
    for (const role of ['manager', 'warehouse', 'branch', 'superadmin'] as const) {
      expect(ROLE_TARGETS[role]).toContain('delivered');
    }
  });

  it('yetkazilgandan keyin holat o‘zgarmaydi', () => {
    expect(TRANSITIONS.delivered).toEqual([]);
  });
});
