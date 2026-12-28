import { describe, expect, it } from 'vitest';
import { firstMonthPaid, firstMonthRequired, nameMatches, phoneKey, pickLead, pickUndatedLead, isMissedCall, funnelCounts, lockExpired, canWorkOn, firstPaymentMade } from './sales-logic.js';

describe('sales-logic', () => {
  it('telefonni oxirgi 9 raqam bo‘yicha solishtiradi', () => {
    expect(phoneKey('+998 (90) 123-45-67')).toBe('901234567');
    expect(phoneKey('90 123 45 67')).toBe('901234567');
  });
  it('ism tartibidan qat’i nazar mos keladi', () => {
    expect(nameMatches({ firstName: 'Hasan', lastName: 'Karimov' }, 'Karimov Hasan Alievich')).toBe(true);
    expect(nameMatches({ firstName: 'Husan', lastName: 'Karimov' }, 'Karimov Hasan')).toBe(false);
    expect(nameMatches({ firstName: 'G‘ayrat', lastName: '' }, 'Gayrat Tursunov')).toBe(true);
  });
  it('egizaklar: ism bo‘yicha to‘g‘ri leadni tanlaydi', () => {
    const twins = [
      { id: 1, firstName: 'Hasan', lastName: 'Karimov', phoneKey: '901234567' },
      { id: 2, firstName: 'Husan', lastName: 'Karimov', phoneKey: '901234567' },
    ];
    expect(pickLead(twins, { fullName: 'Karimov Husan', phones: ['+998901234567'] })).toEqual({ leadId: 2, ambiguous: false });
  });
  it('ism mos kelmasa telefon bo‘yicha, ikkalasi ham mos kelsa aniq emas', () => {
    const leads = [
      { id: 1, firstName: 'Ali', lastName: 'V', phoneKey: '901111111' },
      { id: 2, firstName: 'Vali', lastName: 'G', phoneKey: '902222222' },
    ];
    expect(pickLead(leads, { fullName: 'Sardor Olimov', phones: ['90 222 22 22'] })).toEqual({ leadId: 2, ambiguous: false });
    expect(pickLead(leads, { fullName: 'Sardor Olimov', phones: ['93 000 00 00'] })).toEqual({ leadId: null, ambiguous: false });
    const same = [leads[0], { ...leads[1], phoneKey: '901111111' }];
    expect(pickLead(same, { fullName: 'Sardor', phones: ['901111111'] })).toEqual({ leadId: null, ambiguous: true });
  });
});

describe('birinchi oylik to‘lov (KPI sharti)', () => {
  it('eng kichik narx kerak summa bo‘ladi, 0 va bo‘shlar tashlanadi', () => {
    expect(firstMonthRequired([500000, 0, null, 400000])).toBe(400000);
    expect(firstMonthRequired([0, null])).toBeNull();
  });
  it('to‘liq to‘langan bo‘lsa true, yarim bo‘lsa yoki guruh yo‘q bo‘lsa false', () => {
    expect(firstMonthPaid(400000, 400000)).toBe(true);
    expect(firstMonthPaid(200000, 400000)).toBe(false);
    expect(firstMonthPaid(500000, null)).toBe(false);
  });
});

describe('isMissedCall', () => {
  const at = new Date('2026-12-26T10:00:00Z');
  const later = (min: number) => new Date(at.getTime() + min * 60_000);
  it('marks a planned call missed after the grace period', () => {
    expect(isMissedCall({ status: 'callback', callbackAt: at, missedFor: null }, later(61), 60)).toBe(true);
    expect(isMissedCall({ status: 'interested', callbackAt: at, missedFor: new Date('2026-12-20T10:00:00Z') }, later(61), 60)).toBe(true);
  });
  it('waits until the grace period ends', () => {
    expect(isMissedCall({ status: 'callback', callbackAt: at, missedFor: null }, later(59), 60)).toBe(false);
  });
  it('fines a planned time only once', () => {
    expect(isMissedCall({ status: 'callback', callbackAt: at, missedFor: at }, later(200), 60)).toBe(false);
  });
  it('ignores closed or unplanned leads', () => {
    expect(isMissedCall({ status: 'enrolled', callbackAt: at, missedFor: null }, later(200), 60)).toBe(false);
    expect(isMissedCall({ status: 'callback', callbackAt: null, missedFor: null }, later(200), 60)).toBe(false);
  });
});

describe('funnelCounts', () => {
  const row = (o: Partial<{ status: string; visitedAt: unknown; studentId: unknown; firstPaid: boolean; leftEarly: boolean }>) =>
    ({ status: 'new', visitedAt: null, studentId: null, firstPaid: false, leftEarly: false, ...o });
  it('counts a lead once as came when visited or linked', () => {
    expect(funnelCounts([row({}), row({ visitedAt: '2026-12-01' }), row({ studentId: 's1', visitedAt: '2026-12-01' }), row({ studentId: 's2' })]))
      .toEqual({ leads: 4, came: 3, paid: 0, leftEarly: 0 });
  });
  it('paid needs first month; left early needs a linked student who did not pay', () => {
    expect(funnelCounts([
      row({ studentId: 's1', firstPaid: true }),
      row({ studentId: 's2', leftEarly: true }),
      row({ studentId: 's3', firstPaid: true, leftEarly: true }),
      row({ leftEarly: true }),
    ])).toEqual({ leads: 4, came: 3, paid: 2, leftEarly: 1 });
  });
});


describe('pickLead extra phone', () => {
  it('matches a lead by its extra phone when the name differs', () => {
    const candidates = [
      { id: 1, firstName: 'Ali', lastName: 'Valiyev', phoneKey: '901111111', extraKey: '935555555' },
      { id: 2, firstName: 'Vali', lastName: 'Aliyev', phoneKey: '902222222' },
    ];
    expect(pickLead(candidates, { fullName: 'Hasan Karimov', phones: ['+998 93 555 55 55'] })).toEqual({ leadId: 1, ambiguous: false });
  });
});

describe('umumiy baza', () => {
  const now = new Date('2026-12-27T10:00:00Z');
  it('uchrashuv belgilangandan 10 kun o‘tsa lid bazaga qaytadi', () => {
    expect(lockExpired(new Date('2026-12-17T09:59:00Z'), now)).toBe(true);
    expect(lockExpired(new Date('2026-12-17T10:01:00Z'), now)).toBe(false);
    expect(lockExpired(null, now)).toBe(false);
  });
  it('sotuvchi bazadagi va o‘z lidida ishlaydi, boshqaning qulflangan lidida emas', () => {
    expect(canWorkOn({ assigneeId: null }, { sub: 5, role: 'sales' })).toBe(true);
    expect(canWorkOn({ assigneeId: 5 }, { sub: 5, role: 'sales' })).toBe(true);
    expect(canWorkOn({ assigneeId: 7 }, { sub: 5, role: 'sales' })).toBe(false);
    expect(canWorkOn({ assigneeId: 7 }, { sub: 1, role: 'superadmin' })).toBe(true);
  });
  it('sotuvchi KPI birinchi haqiqiy to‘lovda: oz bo‘lsa ham yoki bo‘lib to‘lasa ham', () => {
    expect(firstPaymentMade(0)).toBe(false);
    expect(firstPaymentMade(50_000)).toBe(true);
  });
  it('voronka: keldi = markazda ro‘yxatdan o‘tdi, to‘ladi = birinchi to‘lov', () => {
    expect(funnelCounts([
      { status: 'new', visitedAt: null, studentId: null, firstPaid: false, leftEarly: false },
      { status: 'enrolled', visitedAt: null, studentId: 'a', firstPaid: true, leftEarly: false },
      { status: 'enrolled', visitedAt: null, studentId: 'b', firstPaid: false, leftEarly: true },
    ])).toEqual({ leads: 3, came: 2, paid: 1, leftEarly: 1 });
  });
});

describe('pickUndatedLead', () => {
  const leads = [
    { id: 1, firstName: 'Ali', lastName: 'Valiyev', phoneKey: '901234567' },
    { id: 2, firstName: 'Hasan', lastName: 'Karimov', phoneKey: '935556677' },
    { id: 3, firstName: 'Husan', lastName: 'Karimov', phoneKey: '935556677' },
  ];
  it('links only when both the name and a phone match', () => {
    expect(pickUndatedLead(leads, { fullName: 'Valiyev Ali', phones: ['+998 90 123 45 67'] })).toEqual({ leadId: 1, ambiguous: false });
    expect(pickUndatedLead(leads, { fullName: 'Valiyev Ali', phones: ['+998 99 000 00 00'] })).toEqual({ leadId: null, ambiguous: false });
    expect(pickUndatedLead(leads, { fullName: 'Boshqa Odam', phones: ['901234567'] })).toEqual({ leadId: null, ambiguous: false });
  });
  it('tells twins with one phone apart by name', () => {
    expect(pickUndatedLead(leads, { fullName: 'Karimov Husan', phones: ['935556677'] })).toEqual({ leadId: 3, ambiguous: false });
  });
});
