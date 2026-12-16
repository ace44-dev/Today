import { decryptPassword, encryptPassword } from './password-vault.js';

describe('password-vault', () => {
  it('shifrlab, qaytarib ochadi', () => {
    const stored = encryptPassword('Ab3-xY9kLm2Q', 'sir');
    expect(stored).not.toContain('Ab3');
    expect(decryptPassword(stored, 'sir')).toBe('Ab3-xY9kLm2Q');
  });
  it('har safar boshqacha shifrlanadi', () => {
    expect(encryptPassword('parol123', 'sir')).not.toBe(encryptPassword('parol123', 'sir'));
  });
  it('boshqa kalit, buzilgan yoki bo‘sh qiymatda null', () => {
    const stored = encryptPassword('parol123', 'sir');
    expect(decryptPassword(stored, 'boshqa')).toBeNull();
    expect(decryptPassword(stored.slice(0, -3) + 'AAA', 'sir')).toBeNull();
    expect(decryptPassword('', 'sir')).toBeNull();
    expect(decryptPassword(null, 'sir')).toBeNull();
    expect(decryptPassword('xato', 'sir')).toBeNull();
  });
});
