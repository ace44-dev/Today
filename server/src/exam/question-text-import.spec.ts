import { describe, expect, it } from 'vitest';
import { looksLikeQuestionText, parseQuestionText } from './question-text-import.js';

describe('parseQuestionText', () => {
  it('reads numbered questions with a star on the right option', () => {
    const result = parseQuestionText(`1. Kuchning SI birligi?\nA) Joul\n*B) Nyuton\nC) Vatt\nD) Paskal\n\n2. Massaning birligi?\nA) kg\nB) g\nC) t\nD) mg\nJavob: A`);
    expect(result.errors).toEqual([]);
    expect(result.questions).toEqual([
      { level: null, prompt: 'Kuchning SI birligi?', options: ['Joul', 'Nyuton', 'Vatt', 'Paskal'], correctIndex: 1 },
      { level: null, prompt: 'Massaning birligi?', options: ['kg', 'g', 't', 'mg'], correctIndex: 0 },
    ]);
  });

  it('takes the level from headings', () => {
    const result = parseQuestionText(`1-bosqich\nQ1?\nA. a\nB. b\n*C. c\nD. d\n2-bosqich\nQ2?\nA. a\nB. b\nC. c\n*D. d`);
    expect(result.questions.map((q) => q.level)).toEqual([1, 2]);
  });

  it('joins multi-line questions', () => {
    const result = parseQuestionText(`Birinchi qator\nikkinchi qator?\nA) 1\n*B) 2\nC) 3\nD) 4`);
    expect(result.questions[0].prompt).toBe('Birinchi qator ikkinchi qator?');
  });

  it('reports questions with a missing answer, wrong option count or duplicates', () => {
    const result = parseQuestionText(`Q1?\nA) a\nB) b\nC) c\nD) d\n\nQ2?\n*A) a\n\nQ3?\nA) x\nB) x\n*C) y\nD) z`);
    expect(result.questions).toEqual([]);
    expect(result.errors).toHaveLength(3);
    expect(result.errors[0]).toContain('Q1?');
  });

  it('detects the text format but not csv', () => {
    expect(looksLikeQuestionText('Q?\nA) a\nB) b\nC) c\nD) d')).toBe(true);
    expect(looksLikeQuestionText('subject;level;savol;v1;v2;v3;v4;togri\nMatematika;1;2+2?;3;4;5;6;2')).toBe(false);
  });

  it('accepts more than four options and up to eight', () => {
    const { questions, errors } = parseQuestionText('1. Pick one\nA) a\nB) b\nC) c\nD) d\n*E) e\nF) f');
    expect(errors).toEqual([]);
    expect(questions[0]).toMatchObject({ options: ['a', 'b', 'c', 'd', 'e', 'f'], correctIndex: 4 });
  });

  it('rejects a single option and an answer letter that does not exist', () => {
    expect(parseQuestionText('1. Only one\n*A) a').errors[0]).toContain('variant');
    expect(parseQuestionText('1. Pick\nA) a\nB) b\nJavob: E').errors[0]).toContain('Javob');
  });
});
