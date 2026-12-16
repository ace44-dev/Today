import { describe, expect, it } from 'vitest';
import { examKindOf } from './courses.js';

describe('examKindOf', () => {
  it('CEFR yoki IELTS kursi skill testini beradi', () => {
    expect(examKindOf(['IELTS'])).toBe('skills');
    expect(examKindOf(['CEFR'])).toBe('skills');
    expect(examKindOf(['General English', 'IELTS', 'SAT Math'])).toBe('skills');
  });

  it('boşqa kurslar oddiy test beradi', () => {
    expect(examKindOf(['General English'])).toBe('standard');
    expect(examKindOf(['General English', 'Turk tili'])).toBe('standard');
    expect(examKindOf(['Matematika'])).toBe('standard');
    expect(examKindOf([])).toBe('standard');
  });
});
