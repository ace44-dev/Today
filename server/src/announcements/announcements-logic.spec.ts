import { describe, expect, it } from 'vitest';
import { announcementHtml, canDelete, eventLine, reminderDue, resolveEvent, resolveTarget } from './announcements-logic.js';

describe("e'lon qoidalari", () => {
  it('superadmin hamma filialga yoki bitta filialga, hamma auditoriyaga yuboradi', () => {
    expect(resolveTarget({ role: 'superadmin', filialId: null }, { audience: 'all' })).toEqual({ audience: 'all', filialId: null, roles: null, groupIds: null });
    expect(resolveTarget({ role: 'superadmin', filialId: null }, { audience: 'students', filialId: 2, roles: ['teacher'] }))
      .toEqual({ audience: 'students', filialId: 2, roles: null, groupIds: null });
  });

  it('bosh menejer (markaziy rol) ham hamma filialga yoki bitta filialga yuboradi', () => {
    expect(resolveTarget({ role: 'head_manager', filialId: null }, { audience: 'all' })).toEqual({ audience: 'all', filialId: null, roles: null, groupIds: null });
    expect(resolveTarget({ role: 'head_manager', filialId: null }, { audience: 'students', filialId: 1 })).toEqual({ audience: 'students', filialId: 1, roles: null, groupIds: null });
  });

  it('HR faqat xodimlarga yuboradi', () => {
    expect(resolveTarget({ role: 'hr', filialId: null }, { audience: 'staff', filialId: 1 })).toEqual({ audience: 'staff', filialId: 1, roles: null, groupIds: null });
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

describe("e'lon: imtihon va tadbir vaqti", () => {
  const NOW = new Date('2026-12-29T09:00:00Z'); // Toshkent: 14:00

  it('oddiy xabarda vaqt va joy saqlanmaydi', () => {
    expect(resolveEvent({ kind: 'note', eventDate: '2026-12-30', eventTime: '10:00', place: 'Xona' }, NOW))
      .toEqual({ kind: 'note', eventAt: null, place: null });
  });

  it('imtihon: Toshkent vaqtidagi kun va soat, joy qirqiladi', () => {
    const r = resolveEvent({ kind: 'exam', eventDate: '2026-12-30', eventTime: '10:00', place: '  Shovot, 3-xona ' }, NOW);
    expect(r.kind).toBe('exam');
    expect(r.eventAt?.toISOString()).toBe('2026-12-30T05:00:00.000Z');
    expect(r.place).toBe('Shovot, 3-xona');
  });

  it('kun yoki soat bo‘lmasa yoki o‘tib ketgan bo‘lsa xato', () => {
    expect(() => resolveEvent({ kind: 'event', eventDate: '2026-12-30' }, NOW)).toThrow(/kun va soat/);
    expect(() => resolveEvent({ kind: 'event', eventDate: '2026-12-30', eventTime: '25:00' }, NOW)).toThrow(/kun va soat/);
    expect(() => resolveEvent({ kind: 'meeting', eventDate: '2026-12-29', eventTime: '13:00' }, NOW)).toThrow(/ötib ketgan/);
  });

  it('vaqt qatori: kun, hafta kuni, soat va joy', () => {
    expect(eventLine(new Date('2026-12-30T05:00:00Z'), 'Shovot, 3-xona')).toBe('30-dekabr, çorşanba, 10:00 · Shovot, 3-xona');
    expect(eventLine(new Date('2026-12-30T05:00:00Z'), null)).toBe('30-dekabr, çorşanba, 10:00');
  });

  it('Telegram matni: turi, sarlavha, vaqt, joy; eslatmada "bugun"; HTML qochiriladi', () => {
    const base = { kind: 'exam' as const, title: 'Ingliz <tili>', body: 'Pasport olib keling', eventAt: new Date('2026-12-30T05:00:00Z'), place: '3-xona' };
    const html = announcementHtml(base);
    expect(html).toContain('<b>Imtihon</b>');
    expect(html).toContain('Ingliz &lt;tili&gt;');
    expect(html).toContain('📅 30-dekabr, çorşanba, 10:00');
    expect(html).toContain('📍 3-xona');
    expect(announcementHtml(base, true)).toContain('Eslatma: bugun 10:00');
    expect(announcementHtml({ ...base, kind: 'note', eventAt: null, place: null })).not.toContain('📅');
  });

  it('eslatma: o‘sha kuni 07:00 dan keyin, vaqt kelmasdan, oldingi kun yozilgan bo‘lsa, bir marta', () => {
    const row = { eventAt: new Date('2026-12-30T09:00:00Z'), createdAt: new Date('2026-12-28T10:00:00Z'), remindedAt: null };
    expect(reminderDue(row, new Date('2026-12-30T01:30:00Z'))).toBe(false); // 06:30
    expect(reminderDue(row, new Date('2026-12-30T02:10:00Z'))).toBe(true); // 07:10
    expect(reminderDue({ ...row, remindedAt: new Date() }, new Date('2026-12-30T02:10:00Z'))).toBe(false);
    expect(reminderDue(row, new Date('2026-12-30T09:30:00Z'))).toBe(false); // vaqt o'tgan
    expect(reminderDue({ ...row, createdAt: new Date('2026-12-30T01:00:00Z') }, new Date('2026-12-30T02:10:00Z'))).toBe(false); // shu kuni yozilgan
    expect(reminderDue(row, new Date('2026-12-29T03:00:00Z'))).toBe(false); // oldingi kun
  });

  it('guruhlar faqat o‘quvchilarga: takror olib tashlanadi, xodimlarga e’londa e’tiborsiz', () => {
    expect(resolveTarget({ role: 'superadmin', filialId: null }, { audience: 'students', groupIds: [3, 3, 5] }).groupIds).toEqual([3, 5]);
    expect(resolveTarget({ role: 'superadmin', filialId: null }, { audience: 'staff', groupIds: [3] }).groupIds).toBeNull();
  });
});
