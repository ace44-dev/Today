import { describe, expect, it } from 'vitest';
import {
  foldKey, heuristicField, matchCourses, normalizeDistrict, normalizeGrade, normalizeMedium, normalizeRow, parseBirthDate, splitPhones, toLatin,
} from './import-logic.js';

describe('import-logic', () => {
  it('kirillni lotinga o‘giradi va ismni tartibga soladi', () => {
    expect(toLatin('Алишер Ҳамидов')).toBe('Alisher Hamidov');
    const { row } = normalizeRow({ full_name: '  АЛИШЕР   ҲАМИДОВ ' }, { catalog: [] });
    expect(row.full_name).toBe('Alisher Hamidov');
  });

  it('telefonni +998 shaklga keltiradi va bir katakdagi ikki raqamni ajratadi', () => {
    expect(splitPhones('90 123 45 67')).toEqual(['+998 90 123 45 67']);
    expect(splitPhones('998901234567, 931112233')).toEqual(['+998 90 123 45 67', '+998 93 111 22 33']);
    expect(splitPhones('12345')).toEqual([]);
    const { row } = normalizeRow({ full_name: 'Ali', phone1: 901234567, phone2: '+998 93 111 22 33' }, { catalog: [] });
    expect(row.phone1).toBe('+998 90 123 45 67');
    expect(row.extra_phones).toEqual(['+998 93 111 22 33']);
  });

  it('sanani turli ko‘rinishdan YYYY-MM-DD ga o‘giradi', () => {
    const now = new Date('2026-12-20T00:00:00Z');
    expect(parseBirthDate('15.03.2010', now)).toBe('2010-03-15');
    expect(parseBirthDate('2010-03-15', now)).toBe('2010-03-15');
    expect(parseBirthDate('15/3/2010', now)).toBe('2010-03-15');
    expect(parseBirthDate(new Date(Date.UTC(2010, 2, 15)), now)).toBe('2010-03-15');
    expect(parseBirthDate(40252, now)).toBe('2010-03-15');
    expect(parseBirthDate('31.02.2010', now)).toBe('');
    expect(parseBirthDate('2090-01-01', now)).toBe('');
    expect(parseBirthDate('abc', now)).toBe('');
  });

  it('sinf, tuman, ta’lim tilini ilova qiymatlariga moslaydi', () => {
    expect(normalizeGrade('9')).toBe('9-sinf');
    expect(normalizeGrade('9-sinf')).toBe('9-sinf');
    expect(normalizeGrade('10 класс')).toBe('10-sinf');
    expect(normalizeGrade('Talaba')).toBe('Talaba');
    expect(normalizeGrade('12')).toBe('');
    expect(normalizeDistrict('Shovot')).toBe('Şovot tumani');
    expect(normalizeDistrict('Bog‘ot tumani')).toBe('Boğot tumani');
    expect(normalizeDistrict('Урганч')).toBe('Urganç şahri');
    expect(normalizeDistrict('Urganch tumani')).toBe('Urganç tumani');
    expect(normalizeDistrict('Toshkent')).toBe('');
    expect(normalizeMedium('uz')).toBe('Özbek');
    expect(normalizeMedium('Рус')).toBe('Rus');
  });

  it('kurslarni katalog nomi bo‘yicha topadi, topilmaganlarini qaytaradi', () => {
    const catalog = ['General English', 'IELTS', 'Matematika', 'Kids: Matematika'];
    expect(matchCourses('IELTS, ingliz tili', catalog)).toEqual({ courses: ['IELTS', 'General English'], unknown: [] });
    expect(matchCourses('Matematika; fizika', catalog)).toEqual({ courses: ['Matematika'], unknown: ['fizika'] });
  });

  it('sarlavhadan ustunni taxmin qiladi', () => {
    expect(heuristicField('F.I.Sh.')).toBe('full_name');
    expect(heuristicField('Telefon raqami')).toBe('phone1');
    expect(heuristicField('Otasining telefoni')).toBe('father_phone');
    expect(heuristicField('Tug‘ilgan sana')).toBe('birth_date');
    expect(heuristicField('Sinf')).toBe('grade');
    expect(heuristicField('Maktab')).toBe('school');
    expect(heuristicField('Izoh')).toBe('');
    expect(foldKey('Şovot tumani')).toBe('shovot tumani');
  });
});
