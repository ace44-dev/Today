import { describe, expect, it } from 'vitest';
import { contactNoteError, contactOnTime, lateTooMuch } from './absence-rules.js';

const at = (hm: string) => new Date(`2026-12-27T${hm}:00+05:00`);

describe('davomat nazorati', () => {
  it('2 soatlik darsda 1 soatdan ko‘p kechiksa — kelmadi', () => {
    expect(lateTooMuch(at('15:01'), at('14:00'), at('16:00'))).toBe(true);
    expect(lateTooMuch(at('15:00'), at('14:00'), at('16:00'))).toBe(false);
    expect(lateTooMuch(at('14:20'), at('14:00'), at('16:00'))).toBe(false);
  });
  it('dars oxiri noto‘g‘ri bo‘lsa qoida qo‘llanmaydi', () => {
    expect(lateTooMuch(at('15:30'), at('14:00'), at('14:00'))).toBe(false);
  });
  it('izoh kamida 10 belgi', () => {
    expect(contactNoteError('band')).not.toBeNull();
    expect(contactNoteError('  Onasi bilan gaplaşdim, kasal  ')).toBeNull();
  });
  it('KPI faqat 20 daqiqa ichida yozilsa', () => {
    expect(contactOnTime(at('14:30'), at('14:10'), 20)).toBe(true);
    expect(contactOnTime(at('14:31'), at('14:10'), 20)).toBe(false);
  });
});
