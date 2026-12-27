import { describe, expect, it } from 'vitest';
import { readSheet } from '../students/import/student-import.service.js';
import { parseSheetRows } from '../hr/hr-test-import-logic.js';
import { buildQuestionTemplate, subjectSample } from './question-template.js';

const rowsOf = async (buffer: Buffer) => {
  const sheet = await readSheet(buffer, 'namuna.xlsx');
  return [sheet.headers, ...sheet.rows.map((r) => r.map((c) => (c === null ? '' : String(c))))];
};

describe('question template', () => {
  it('shablon o‘zgartirilmay yuklansa 2 ta namuna savol o‘qiladi', async () => {
    const parsed = parseSheetRows(await rowsOf(await buildQuestionTemplate('Matematika')));
    expect(parsed.skipped).toBe(0);
    expect(parsed.questions).toHaveLength(2);
    expect(parsed.questions[0].options.length).toBeGreaterThanOrEqual(2);
  });
  it('shablonda A–F ustunlari bor: 5 va 6 variantli savol ham o‘qiladi', async () => {
    const buffer = await buildQuestionTemplate(undefined);
    const rows = await rowsOf(buffer);
    expect(rows[0].slice(0, 7)).toEqual(['Savol', 'A', 'B', 'C', 'D', 'E', 'F']);
    const parsed = parseSheetRows(rows);
    expect(parsed.questions.map((q) => q.options.length)).toEqual([4, 5]);
    expect(parsed.questions[1].correct).toBe(2);
  });
  it('fanga qarab namuna: matematika, ingliz tili, boshqa fan', () => {
    expect(subjectSample('Matematika')[0][0]).toMatch(/\d/);
    expect(subjectSample('Ingliz tili')[0][0]).toMatch(/[A-Za-z]{3}/);
    expect(subjectSample('English')).toEqual(subjectSample('Ingliz tili'));
    expect(subjectSample(undefined)).toHaveLength(2);
  });
});
