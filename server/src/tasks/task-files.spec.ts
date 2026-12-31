import { describe, expect, it } from 'vitest';
import { cleanStepFiles, MAX_STEP_FILES, stepFileKind, TASK_FILE_URL } from './task-files.js';

describe('task step files', () => {
  it('accepts only our own uploads of allowed types', () => {
    expect(TASK_FILE_URL.test('/uploads/mabc12-0123456789abcdef.mp4')).toBe(true);
    expect(TASK_FILE_URL.test('/uploads/mabc12-0123456789abcdef.pdf')).toBe(true);
    expect(TASK_FILE_URL.test('/uploads/mabc12-0123456789abcdef.docx')).toBe(true);
    expect(TASK_FILE_URL.test('https://evil.example/x.pdf')).toBe(false);
    expect(TASK_FILE_URL.test('/uploads/mabc12-0123456789abcdef.exe')).toBe(false);
    expect(TASK_FILE_URL.test('/uploads/../.env')).toBe(false);
  });

  it('names the kind by extension', () => {
    expect(stepFileKind('/uploads/a-0123456789abcdef.webp')).toBe('image');
    expect(stepFileKind('/uploads/a-0123456789abcdef.webm')).toBe('video');
    expect(stepFileKind('/uploads/a-0123456789abcdef.pdf')).toBe('pdf');
    expect(stepFileKind('/uploads/a-0123456789abcdef.xlsx')).toBe('office');
  });

  it('drops duplicates, trims names and gives a default name', () => {
    const out = cleanStepFiles([
      { url: '/uploads/a-0123456789abcdef.pdf', name: '  Hisobot  ' },
      { url: '/uploads/a-0123456789abcdef.pdf', name: 'takror' },
      { url: '/uploads/b-0123456789abcdef.mp4', name: '   ' },
    ]);
    expect(out).toEqual([
      { url: '/uploads/a-0123456789abcdef.pdf', name: 'Hisobot' },
      { url: '/uploads/b-0123456789abcdef.mp4', name: 'Video' },
    ]);
  });

  it('keeps at most the limit', () => {
    const many = Array.from({ length: MAX_STEP_FILES + 3 }, (_, i) => ({ url: `/uploads/a${i}-0123456789abcdef.jpg`, name: `r${i}` }));
    expect(cleanStepFiles(many)).toHaveLength(MAX_STEP_FILES);
    expect(cleanStepFiles(undefined)).toEqual([]);
  });
});
