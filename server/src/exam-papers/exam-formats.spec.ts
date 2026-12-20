import { describe, expect, it } from 'vitest';
import { PAPER_FORMATS, formatAllowsSubject, isPaperFormat } from './exam-formats.js';
import { SUBJECT_KINDS, formatsForSubject } from './exam-subjects.js';

describe('paper formats', () => {
  it('accepts listed formats only', () => {
    for (const format of PAPER_FORMATS) expect(isPaperFormat(format)).toBe(true);
    expect(isPaperFormat('sat')).toBe(false);
    expect(isPaperFormat(null)).toBe(false);
    expect(isPaperFormat(undefined)).toBe(false);
  });

  it('has no duplicates', () => {
    expect(new Set(PAPER_FORMATS).size).toBe(PAPER_FORMATS.length);
  });

  it('every subject kind offers only known formats', () => {
    for (const kind of SUBJECT_KINDS) {
      const formats = formatsForSubject('Boshqa fan', kind);
      expect(formats.length).toBeGreaterThan(0);
      for (const format of formats) expect(isPaperFormat(format)).toBe(true);
    }
  });

  it('keeps other subjects out of a format', () => {
    expect(formatAllowsSubject('sat-math', { name: 'Matematika', kind: 'school' })).toBe(true);
    expect(formatAllowsSubject('sat-math', { name: 'Kimyo', kind: 'school' })).toBe(false);
    expect(formatAllowsSubject('sat-english', { name: 'Matematika', kind: 'school' })).toBe(false);
    expect(formatAllowsSubject('sat-english', { name: 'Ingliz tili', kind: 'language' })).toBe(true);
    expect(formatAllowsSubject('cefr-ielts', { name: 'IELTS', kind: 'language' })).toBe(true);
    expect(formatAllowsSubject('school-test', { name: 'Ingliz tili', kind: 'language' })).toBe(false);
  });

  it('a new language subject gets the skill formats, a new school subject gets tests', () => {
    expect(formatsForSubject('Koreys tili', 'language')).toEqual(['cefr-ielts', 'entrance']);
    expect(formatsForSubject('Fizika', 'school')).toEqual(['school-test', 'national-certificate']);
    expect(formatsForSubject('Rus tili (razgovor)', 'any')).toEqual(['school-test', 'humanities', 'cefr-ielts', 'entrance', 'national-certificate']);
    expect(formatsForSubject('Adabiyot', 'humanities')).toEqual(['humanities', 'national-certificate']);
  });
});
