import { describe, expect, it } from 'vitest';
import { missingRequired } from './completeness.js';

const base = {
  fullName: 'Ali Valiyev', phone1: '+998 90 123 45 67', birthDate: '2010-01-01', grade: '9-sinf',
  school: '12-maktab', medium: 'O\'zbek', courses: ['Matematika'],
};

describe('missingRequired', () => {
  it('asosiy va o\'qish bo\'limlari to\'liq bo\'lsa, hech narsa yetishmaydi (manzil va ota-ona shart emas)', () => {
    expect(missingRequired(base)).toEqual([]);
  });

  it('bo\'sh anketada hamma majburiy maydon sanaladi', () => {
    expect(missingRequired({ fullName: '', phone1: '', birthDate: '', grade: '', school: '', medium: '', courses: [] }))
      .toEqual(['ism-familiya', 'asosiy telefon', 'tug‘ilgan sana', 'sinf', 'o‘qish joyi', 'ta’lim tili', 'kurs']);
  });

  it('talabada fakultet ham majburiy', () => {
    expect(missingRequired({ ...base, grade: 'Talaba' })).toEqual(['fakultet']);
    expect(missingRequired({ ...base, grade: 'Talaba', faculty: 'Huquq' })).toEqual([]);
  });
});
