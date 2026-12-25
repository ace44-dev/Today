import { describe, expect, it } from 'vitest';
import { firstMonthPaid, firstMonthRequired, nameMatches, phoneKey, pickLead } from './sales-logic.js';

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
