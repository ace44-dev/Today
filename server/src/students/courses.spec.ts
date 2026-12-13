import { describe, expect, it } from 'vitest';
import { examKindOf } from './courses.js';

describe('examKindOf', () => {
  it('CEFR yoki IELTS kursi skill testini beradi', () => {
    expect(examKindOf(['IELTS'])).toBe('skills');
    expect(examKindOf(['CEFR'])).toBe('skills');
    expect(examKindOf(['Beginner', 'IELTS', 'SAT Math'])).toBe('skills');
  });

  it('boshqa kurslar oddiy test beradi', () => {
    expect(examKindOf(['Beginner'])).toBe('standard');
    expect(examKindOf(['Pre CEFR/IELTS', 'Turk tili'])).toBe('standard');
    expect(examKindOf(['Matematika — Oddiy kurs'])).toBe('standard');
    expect(examKindOf([])).toBe('standard');
  });
});
