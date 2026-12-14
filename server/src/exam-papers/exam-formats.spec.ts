import { describe, expect, it } from 'vitest';
import { EXAM_SUBJECTS } from './exam-subjects.js';
import { FORMAT_SUBJECTS, PAPER_FORMATS, formatAllowsSubject, isPaperFormat } from './exam-formats.js';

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

  it('every format has subjects and they are all known exam subjects', () => {
    for (const format of PAPER_FORMATS) {
      expect(FORMAT_SUBJECTS[format].length).toBeGreaterThan(0);
      for (const subject of FORMAT_SUBJECTS[format]) expect(EXAM_SUBJECTS as readonly string[]).toContain(subject);
    }
  });

  it('keeps other subjects out of a format', () => {
    expect(formatAllowsSubject('sat-math', 'Matematika')).toBe(true);
    expect(formatAllowsSubject('sat-math', 'Fizika')).toBe(false);
    expect(formatAllowsSubject('sat-english', 'Matematika')).toBe(false);
    expect(formatAllowsSubject('cefr-ielts', 'IELTS')).toBe(true);
    expect(formatAllowsSubject('school-test', 'Ingliz tili')).toBe(false);
  });
});
