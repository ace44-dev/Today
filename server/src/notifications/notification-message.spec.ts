import { describe, expect, it } from 'vitest';
import { buildDebtMessage, normalizePhone } from './notification-message.js';
import { createSmsProvider } from './sms-provider.js';

describe('normalizePhone', () => {
  it('normalizes common Uzbek formats', () => {
    expect(normalizePhone('+998 90 123 45 67')).toBe('998901234567');
    expect(normalizePhone('90-123-45-67')).toBe('998901234567');
    expect(normalizePhone('998901234567')).toBe('998901234567');
  });
  it('rejects invalid or empty numbers', () => {
    expect(normalizePhone('')).toBeNull();
    expect(normalizePhone(null)).toBeNull();
    expect(normalizePhone('12345')).toBeNull();
    expect(normalizePhone('+1 555 123 4567')).toBeNull();
  });
});

describe('buildDebtMessage', () => {
  it('includes student, group, grouped amount and center name', () => {
    const text = buildDebtMessage({ centerName: 'Today', studentName: 'Ali Valiyev', groups: 'Matematika A1', debt: 1250000 });
    expect(text).toContain('Ali Valiyev');
    expect(text).toContain('Matematika A1');
    expect(text).toContain('1 250 000 söm');
    expect(text.endsWith('Today')).toBe(true);
  });
});

describe('createSmsProvider', () => {
  it('defaults to the non-delivering log provider', () => {
    const provider = createSmsProvider({});
    expect(provider.name).toBe('log');
    expect(provider.delivers).toBe(false);
  });
  it('requires credentials for eskiz', () => {
    expect(() => createSmsProvider({ SMS_PROVIDER: 'eskiz' })).toThrow(/ESKIZ_EMAIL/);
    expect(createSmsProvider({ SMS_PROVIDER: 'eskiz', ESKIZ_EMAIL: 'a@b.uz', ESKIZ_PASSWORD: 'x' }).delivers).toBe(true);
  });
});
