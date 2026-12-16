import { describe, expect, it } from 'vitest';
import { ROLE_TARGETS, TRANSITIONS } from './books.service.js';

describe('buyurtma holatini kim özgartiradi', () => {
  it('naşriyot "yetkazildi"ni özi belgilay olmaydi', () => {
    expect(ROLE_TARGETS.publisher).not.toContain('delivered');
    expect(ROLE_TARGETS.publisher).toContain('delivering');
  });

  it('qabul qilgan tomon (markaz) yetkazilganini tasdiqlaydi', () => {
    for (const role of ['manager', 'warehouse', 'branch', 'superadmin'] as const) {
      expect(ROLE_TARGETS[role]).toContain('delivered');
    }
  });

  it('yetkazilgandan keyin holat özgarmaydi', () => {
    expect(TRANSITIONS.delivered).toEqual([]);
  });
});
