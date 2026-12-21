import { describe, expect, it } from 'vitest';
import { normalizeUzPhone, splitFullName } from './hr-application-logic.js';

describe('normalizeUzPhone', () => {
  it('turli yozuvlarni bitta ko\'rinishga keltiradi', () => {
    expect(normalizeUzPhone('90 123 45 67')).toBe('+998901234567');
    expect(normalizeUzPhone('+998 (90) 123-45-67')).toBe('+998901234567');
    expect(normalizeUzPhone('998901234567')).toBe('+998901234567');
  });
  it('yaroqsizni rad etadi', () => {
    expect(normalizeUzPhone('12345')).toBeNull();
    expect(normalizeUzPhone('+1 202 555 0100')).toBeNull();
  });
});

describe('splitFullName', () => {
  it('familiya, ism, sharif', () => {
    expect(splitFullName('Karimov Anvar Bahodir o\'g\'li')).toEqual({ lastName: 'Karimov', firstName: 'Anvar', middleName: 'Bahodir o\'g\'li' });
  });
  it('ikki so\'z va bitta so\'z', () => {
    expect(splitFullName('  Karimov   Anvar ')).toEqual({ lastName: 'Karimov', firstName: 'Anvar', middleName: null });
    expect(splitFullName('Anvar')).toEqual({ lastName: 'Anvar', firstName: 'Anvar', middleName: null });
  });
});
