import { describe, expect, it } from 'vitest';
import { generateNamedPassword, generatePassword } from './password.js';

describe('generatePassword', () => {
  it('uzunligi, belgilar turi va öxşaş belgilarsiz', () => {
    for (let i = 0; i < 200; i += 1) {
      const password = generatePassword();
      expect(password).toHaveLength(12);
      expect(password).toMatch(/[a-z]/);
      expect(password).toMatch(/[A-Z]/);
      expect(password).toMatch(/\d/);
      expect(password).not.toMatch(/[0OIl1]/);
    }
  });
  it('har safar har xil', () => {
    expect(new Set(Array.from({ length: 50 }, () => generatePassword())).size).toBe(50);
  });
});

describe('generateNamedPassword', () => {
  it('ism bilan boshlanadi va kamida 8 belgi bo‘ladi', () => {
    for (let i = 0; i < 50; i += 1) {
      const password = generateNamedPassword('Azizbek Davlatyorov');
      expect(password).toMatch(/^Azizbek[2-9]{4}$/);
    }
    expect(generateNamedPassword('Ali Valiyev', 8)).toMatch(/^Ali[2-9]{5}$/);
  });

  it('ö, ğ, ş kabi belgilar tashlanadi; ism yaroqsiz bo‘lsa "Today"', () => {
    expect(generateNamedPassword('Şerzod Öktamov')).toMatch(/^Serzod[2-9]{4}$/);
    expect(generateNamedPassword('  ')).toMatch(/^Today[2-9]{4}$/);
    expect(generateNamedPassword('Ян')).toMatch(/^Today[2-9]{4}$/);
  });
});
