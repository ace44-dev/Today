import { describe, expect, it } from 'vitest';
import { resolveSkills, skillFromName } from './skill-from-name.js';

describe('skillFromName', () => {
  it('finds the skill in English and Uzbek file names', () => {
    expect(skillFromName('IELTS Listening 1.pdf')).toBe('listening');
    expect(skillFromName('reading-passages.pdf')).toBe('reading');
    expect(skillFromName('Yozma ish.pdf')).toBe('writing');
    expect(skillFromName("og'zaki.pdf")).toBe('speaking');
    expect(skillFromName('Öqish matni.pdf')).toBe('reading');
  });
  it('returns null when the name says nothing', () => {
    expect(skillFromName('mock-1.pdf')).toBeNull();
  });
});

describe('resolveSkills', () => {
  it('uses the given skill, falls back to the file name, then general', () => {
    expect(resolveSkills('["writing","bad",""]', ['a.pdf', 'Reading.pdf', 'x.pdf'])).toEqual(['writing', 'reading', 'general']);
    expect(resolveSkills(undefined, ['listening.pdf'])).toEqual(['listening']);
  });
});
