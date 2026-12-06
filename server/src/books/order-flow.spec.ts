import { describe, expect, it } from 'vitest';
import { LOGIN_ROLES } from '../auth/roles.js';
import { ORDER_STATUSES } from './dto/books.dto.js';
import { ROLE_TARGETS, TRANSITIONS } from './books.service.js';

describe('book order flow', () => {
  it('defines transitions for every status, only to known statuses', () => {
    for (const status of ORDER_STATUSES) {
      expect(TRANSITIONS[status]).toBeDefined();
      for (const next of TRANSITIONS[status]) expect(ORDER_STATUSES).toContain(next);
    }
  });

  it('treats delivered and cancelled as final', () => {
    expect(TRANSITIONS.delivered).toEqual([]);
    expect(TRANSITIONS.cancelled).toEqual([]);
  });

  it('only moves forward along new → accepted → printing → ready → delivered', () => {
    expect(TRANSITIONS.new).toContain('accepted');
    expect(TRANSITIONS.new).not.toContain('printing');
    expect(TRANSITIONS.printing).toEqual(['ready']);
    expect(TRANSITIONS.ready).toEqual(['delivering', 'delivered']);
  });

  it('defines targets for every login role', () => {
    for (const role of LOGIN_ROLES) expect(ROLE_TARGETS[role]).toBeDefined();
  });

  it('keeps production steps with the publisher, not the manager', () => {
    for (const step of ['accepted', 'printing', 'ready', 'delivering'] as const) {
      expect(ROLE_TARGETS.publisher).toContain(step);
      expect(ROLE_TARGETS.manager).not.toContain(step);
    }
    expect(ROLE_TARGETS.manager).toContain('cancelled');
  });

  it('gives examiners and teachers no order powers, admins all of them', () => {
    expect(ROLE_TARGETS.examiner).toEqual([]);
    expect(ROLE_TARGETS.teacher).toEqual([]);
    expect([...ROLE_TARGETS.superadmin].sort()).toEqual([...ORDER_STATUSES].sort());
  });
});
