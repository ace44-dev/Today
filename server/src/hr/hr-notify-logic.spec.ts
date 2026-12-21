import { describe, expect, it } from 'vitest';
import { applicationText, examAssignedText, leaveDecisionText, leaveRequestText, suspiciousReasons, suspiciousText } from './hr-notify-logic.js';

describe('hr-notify-logic', () => {
  it('foydalanuvchi matnini escape qiladi', () => {
    const t = applicationText({ fullName: '<b>Ali</b> & Vali', filialName: 'Urganch', phone: '+998901234567' });
    expect(t).toContain('&lt;b&gt;Ali&lt;/b&gt; &amp; Vali');
    expect(t).not.toContain('<b>Ali');
  });
  it('ta‘til so‘rovi kunlar sonini hisoblaydi', () => {
    const t = leaveRequestText({ fullName: 'Ali Vali', positionName: 'Menejer', kind: 'vacation', dateFrom: '2026-12-22', dateTo: '2026-12-26', reason: 'Safar' });
    expect(t).toContain('22.12–26.12');
    expect(t).toContain('5 kun');
    expect(t).toContain('Sabab: Safar');
  });
  it('bir kunlik ta‘til sanasi bitta chiqadi', () => {
    expect(leaveRequestText({ fullName: 'A', kind: 'sick', dateFrom: '2026-12-22', dateTo: '2026-12-22' })).toContain('22.12 · 1 kun');
  });
  it('qaror xabari tasdiq va rad holatini ajratadi', () => {
    expect(leaveDecisionText({ kind: 'vacation', dateFrom: '2026-12-22', dateTo: '2026-12-26', decision: 'approved' })).toContain('tasdiqlandi');
    const r = leaveDecisionText({ kind: 'vacation', dateFrom: '2026-12-22', dateTo: '2026-12-26', decision: 'rejected', note: 'Band' });
    expect(r).toContain('rad etildi');
    expect(r).toContain('Izoh: Band');
  });
  it('shubhali belgilar faqat kerakli bayroqlardan', () => {
    expect(suspiciousReasons(['late', 'manual'])).toEqual([]);
    expect(suspiciousReasons(['late', 'outside_geofence', 'no_photo'])).toEqual(['Joylaşuv filialdan tashqarida', 'Selfi yöq']);
  });
  it('shubhali xabarda masofa va vaqt bor', () => {
    const t = suspiciousText({ fullName: 'Ali', filialName: 'Shovot', time: '09:12', reasons: ['Joylaşuv filialdan tashqarida'], distanceM: 230 });
    expect(t).toContain('Kiriş 09:12');
    expect(t).toContain('230 m');
  });
  it('imtihon xabari varaq nomini escape qiladi', () => {
    expect(examAssignedText('A & B')).toContain('A &amp; B');
  });
});
