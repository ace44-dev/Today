import { describe, expect, it } from 'vitest';
import { dealWarning, validateDeal } from './deal-logic.js';

describe('validateDeal', () => {
  it('kelishildi izohsiz ham qabul qilinadi', () => {
    expect(validateDeal('agreed', undefined)).toEqual({ decision: 'agreed', note: '' });
  });
  it('rad etishda sabab majburiy', () => {
    expect(() => validateDeal('declined', '  ')).toThrow('sababini');
    expect(validateDeal('declined', ' narx qimmat ').note).toBe('narx qimmat');
  });
  it('noma’lum qaror va uzun izoh rad etiladi', () => {
    expect(() => validateDeal('pending', '')).toThrow('Qaror');
    expect(() => validateDeal('agreed', 'x'.repeat(301))).toThrow('300');
  });
});

describe('dealWarning', () => {
  it('kelishilgan bo‘lsa ogohlantirish yo‘q', () => expect(dealWarning('agreed')).toBeNull());
  it('kutilmoqda va rad etilgan uchun ogohlantiradi', () => {
    expect(dealWarning('pending')).toContain('hali');
    expect(dealWarning('declined')).toContain('rad');
    expect(dealWarning(undefined)).toContain('hali');
  });
});
