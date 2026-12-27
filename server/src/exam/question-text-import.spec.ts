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

  it('reads a star after the option text with five or six options', () => {
    const { questions, errors } = parseQuestionText('1. Pick one\nA) a\nB) b\nC) c\nD) d\nE) e *\n\n2. Next\nA) a\nB) b *\nC) c\nD) d\nE) e\nF) f');
    expect(errors).toEqual([]);
    expect(questions.map((q) => [q.options.length, q.correctIndex])).toEqual([[5, 4], [6, 1]]);
  });

  it('takes answers from a key at the end', () => {
    const text = '1. One?\nA) a\nB) b\nC) c\n\n2. Two?\nA) a\nB) b\nC) c\nD) d\nE) e\n\nJavoblar kaliti: 1-B, 2-E';
    const { questions, errors } = parseQuestionText(text);
    expect(errors).toEqual([]);
    expect(questions.map((q) => q.correctIndex)).toEqual([1, 4]);
    expect(parseQuestionText('1. One?\nA) a\nB) b\n2. Two?\nA) a\nB) b\n1-A, 2-B').questions.map((q) => q.correctIndex)).toEqual([0, 1]);
  });

  it('matches the key to the questions of its own level', () => {
    const text = '1-bosqich\n1. Easy?\nA) a\nB) b\nJavoblar: 1-B\n2-bosqich\n1. Middle?\nA) a\nB) b\nC) c\nJavoblar: 1-C';
    const { questions, errors } = parseQuestionText(text);
    expect(errors).toEqual([]);
    expect(questions.map((q) => [q.level, q.correctIndex])).toEqual([[1, 1], [2, 2]]);
  });

  it('still reports a question the key does not cover', () => {
    const { questions, errors } = parseQuestionText('1. One?\nA) a\nB) b\n2. Two?\nA) a\nB) b\nJavoblar: 1-A');
    expect(questions).toHaveLength(1);
    expect(errors[0]).toContain('Two?');
  });

  it('skips a title, rules and closing notes written around the questions', () => {
    const text = 'Namuna\nQoida: har savol raqam bilan boshlanadi.\n- To‘g‘ri javob yoniga *\n\n1. One?\nA) a\nB) b *\n\nYuklagandan keyin tekshiring.';
    const { questions, errors } = parseQuestionText(text);
    expect(errors).toEqual([]);
    expect(questions).toEqual([{ level: null, prompt: 'One?', options: ['a', 'b'], correctIndex: 1 }]);
  });

  it('still reports a numbered question that has no options', () => {
    const { questions, errors } = parseQuestionText('1. Lost?\n2. Two?\nA) a\nB) b *');
    expect(questions).toHaveLength(1);
    expect(errors[0]).toContain('Lost?');
  });

  it('rejects a single option and an answer letter that does not exist', () => {
    expect(parseQuestionText('1. Only one\n*A) a').errors[0]).toContain('variant');
    expect(parseQuestionText('1. Pick\nA) a\nB) b\nJavob: E').errors[0]).toContain('Javob');
  });
});
