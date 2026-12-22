import { describe, expect, it } from 'vitest';
import {
  hrHeuristicField, normalizeEmployeeRow, normalizeGender, normalizePayType, normalizeStatus, parseMoney, splitFullName,
} from './hr-import-logic.js';

describe('hr import logic', () => {
  it('F.I.O ni familiya, ism va otasining ismiga ajratadi', () => {
    expect(splitFullName('ABDALOVA SHAHNOZA')).toEqual({ last: 'Abdalova', first: 'Shahnoza', middle: '' });
    expect(splitFullName('Ахмеджонов Жавохир Рустам огли')).toEqual({ last: 'Axmedjonov', first: 'Javoxir', middle: 'Rustam Ogli' });
  });

  it('holat, ish haqi turi va jinsni tushunadi', () => {
    expect(normalizeStatus('Faol')).toBe('active');
    expect(normalizeStatus('Sinov muddati')).toBe('probation');
    expect(normalizeStatus('Ta’tilda')).toBe('leave');
    expect(normalizeStatus('Ishdan bo‘shatilgan')).toBe('dismissed');
    expect(normalizeStatus('Уволен')).toBe('dismissed');
    expect(normalizePayType('Oylik')).toBe('monthly');
    expect(normalizePayType('Kunlik')).toBe('daily');
    expect(normalizePayType('Soatlik')).toBe('hourly');
    expect(normalizeGender('Erkak')).toBe('male');
    expect(normalizeGender('Ayol')).toBe('female');
    expect(normalizeGender('Женский')).toBe('female');
  });

  it('pulni turli yozuvdan oladi', () => {
    expect(parseMoney(3500000)).toBe(3500000);
    expect(parseMoney('3 500 000')).toBe(3500000);
    expect(parseMoney('1.200.000 so‘m')).toBe(1200000);
    expect(parseMoney('3,5 mln')).toBe(3500000);
    expect(parseMoney('abc')).toBeNull();
    expect(parseMoney('')).toBeNull();
  });

  it('qatorni tozalaydi va muammolarni aytadi', () => {
    const ok = normalizeEmployeeRow({
      full_name: 'Alimova Nodira', phone: '90 123 45 67', birth_date: '26.12.2004', hire_date: '11.10.2025',
      status: 'Faol', pay_amount: '0', department: 'Adminstratsiya bo‘limi', position: 'Bosh menejer', pinfl: '12345678901234',
    });
    expect(ok.issues).toEqual([]);
    expect(ok.row).toMatchObject({
      last_name: 'Alimova', first_name: 'Nodira', phone: '+998 90 123 45 67', birth_date: '2004-12-26', hire_date: '2025-10-11',
      status: 'active', pay_type: 'monthly', pay_amount: 0, pinfl: '12345678901234',
    });
    const bad = normalizeEmployeeRow({ full_name: 'Karimov', phone: '123', pinfl: '123', status: 'noma’lum', email: 'x' });
    expect(bad.issues.length).toBeGreaterThanOrEqual(4);
    expect(bad.row.first_name).toBe('');
  });

  it('ustun sarlavhasini taxmin qiladi', () => {
    expect(hrHeuristicField('F.I.O')).toBe('full_name');
    expect(hrHeuristicField('Bo‘lim')).toBe('department');
    expect(hrHeuristicField('Lavozim')).toBe('position');
    expect(hrHeuristicField('Tug‘ilgan sana')).toBe('birth_date');
    expect(hrHeuristicField('Ish boshlagan')).toBe('hire_date');
    expect(hrHeuristicField('Ish haqi')).toBe('pay_amount');
    expect(hrHeuristicField('Ish haqi turi')).toBe('pay_type');
    expect(hrHeuristicField('Holat')).toBe('status');
    expect(hrHeuristicField('Должность')).toBe('position');
    expect(hrHeuristicField('№')).toBe('');
  });
});
