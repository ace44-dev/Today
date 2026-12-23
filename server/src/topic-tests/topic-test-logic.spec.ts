import { describe, expect, it } from 'vitest';
import { faultFor, gradeAnswers, levelUnlocked, normalizeQuestions } from './topic-test-logic.js';

describe('topic-test-logic', () => {
  const qs = normalizeQuestions([
    { text: ' 2+2 ? ', options: ['3', '4', ''], correct: 1 },
    { text: 'Poytaxt?', options: ['Toshkent', 'Samarqand'], correct: 0 },
  ]);

  it('savollarni tozalaydi va xatoni aytadi', () => {
    expect(qs[0]).toEqual({ text: '2+2 ?', options: ['3', '4'], correct: 1 });
    expect(() => normalizeQuestions([{ text: 'x', options: ['a'], correct: 0 }])).toThrow(/2 tadan 6/);
    expect(() => normalizeQuestions([{ text: 'x', options: ['a', 'b'], correct: 5 }])).toThrow(/tögri javob/);
    expect(() => normalizeQuestions([{ text: '', options: ['a', 'b'], correct: 0 }])).toThrow(/matni/);
  });

  it('baholaydi', () => {
    expect(gradeAnswers(qs, [1, 0])).toEqual({ correct: 2, total: 2, percent: 100 });
    expect(gradeAnswers(qs, [1, 1])).toEqual({ correct: 1, total: 2, percent: 50 });
    expect(gradeAnswers(qs, null).correct).toBe(0);
  });

  it('aybdor: 1–2-daraja o‘qituvchi, 3-daraja o‘quvchi', () => {
    expect(faultFor(1, false)).toBe('teacher');
    expect(faultFor(2, false)).toBe('teacher');
    expect(faultFor(3, false)).toBe('student');
    expect(faultFor(3, true)).toBeNull();
  });

  it('daraja oldingisi ishlangach ochiladi', () => {
    expect(levelUnlocked(1, new Set())).toBe(true);
    expect(levelUnlocked(2, new Set())).toBe(false);
    expect(levelUnlocked(2, new Set([1]))).toBe(true);
    expect(levelUnlocked(3, new Set([1]))).toBe(false);
    // 2-daraja nashr qilinmagan: 3-daraja 1-darajadan keyin ochiladi
    expect(levelUnlocked(3, new Set([1]), new Set([1, 3]))).toBe(true);
  });
});
