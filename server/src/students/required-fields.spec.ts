import { describe, expect, it } from 'vitest';
import { missingRequired } from './completeness.js';

const base = {
  fullName: 'Ali Valiyev', phone1: '+998 90 123 45 67', birthDate: '2010-01-01', grade: '9-sinf',
  school: '12-maktab', medium: 'Özbek', courses: ['Matematika'],
};

describe('missingRequired', () => {
  it('asosiy va öqiş bölimlari töliq bölsa, heç narsa yetişmaydi (manzil va ota-ona şart emas)', () => {
    expect(missingRequired(base)).toEqual([]);
  });

  it('böş anketada hamma majburiy maydon sanaladi', () => {
    expect(missingRequired({ fullName: '', phone1: '', birthDate: '', grade: '', school: '', medium: '', courses: [] }))
      .toEqual(['ism-familiya', 'asosiy telefon', 'tuğilgan sana', 'sinf', 'öqiş joyi', 'ta’lim tili', 'kurs']);
  });

  it('talabada fakultet ham majburiy', () => {
    expect(missingRequired({ ...base, grade: 'Talaba' })).toEqual(['fakultet']);
    expect(missingRequired({ ...base, grade: 'Talaba', faculty: 'Huquq' })).toEqual([]);
  });
});
