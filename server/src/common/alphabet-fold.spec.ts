import { describe, expect, it } from 'vitest';
import { foldAlphabet } from './alphabet-fold.js';
import { likeTerm } from './pagination.js';

describe('foldAlphabet', () => {
  it('eski va yangi yozuvni bir xil kalitga keltiradi', () => {
    const pairs: [string, string][] = [
      ['Shuhrat', 'Şuhrat'],
      ['Chinor', 'Çinor'],
      ["O'g'il", 'Öğil'],
      ['O‘zbek', 'Özbek'],
      ['Go‘zal', 'Gözal'],
      ['Oʻqituvchi', 'Öqituvçi'],
      ['TOSHKENT', 'Toşkent'],
    ];
    for (const [oldForm, newForm] of pairs) expect(foldAlphabet(oldForm)).toBe(foldAlphabet(newForm));
  });

  it('kalit aniq ko‘rinishda', () => {
    expect(foldAlphabet("O'g'il")).toBe('ogil');
    expect(foldAlphabet('Şuhrat Çinor')).toBe('shuhrat chinor');
    expect(foldAlphabet('Ö Ğ Ü İ ı')).toBe('o g u i i');
  });

  it('boshqa matnga tegmaydi', () => {
    expect(foldAlphabet("ma'no 123 ali@x.uz")).toBe('mano 123 ali@x.uz');
    expect(foldAlphabet('')).toBe('');
  });

  it('likeTerm: bo‘sh bo‘lsa null, LIKE belgilari qochiriladi, yozuv solishtiriladi', () => {
    expect(likeTerm('   ')).toBeNull();
    expect(likeTerm(undefined)).toBeNull();
    expect(likeTerm('Şuhrat')).toBe('%shuhrat%');
    expect(likeTerm('50%_o')).toBe('%50\\%\\_o%');
  });
});
