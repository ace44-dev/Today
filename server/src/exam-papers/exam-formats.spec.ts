import { describe, expect, it } from 'vitest';
import { PAPER_FORMATS, isPaperFormat } from './exam-formats.js';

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
});
