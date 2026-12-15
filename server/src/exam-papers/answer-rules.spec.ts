import { describe, expect, it } from 'vitest';
import { BadRequestException } from '@nestjs/common';
import { formatIndexList, parseIndexList, splitAlternatives } from './answer-rules.js';
import { normalizeQuestion } from './exam-papers.service.js';
import { isCorrect, scoreSitting, type SnapshotQuestion } from '../exam-events/exam-event-logic.js';

const q = (patch: Partial<SnapshotQuestion>): SnapshotQuestion =>
  ({ id: 1, kind: 'short', prompt: 'x', options: null, correctIndex: null, answer: null, points: 1, ...patch }) as SnapshotQuestion;

describe('parseIndexList', () => {
  it('tartiblaydi va takrorni olib tashlaydi', () => {
    expect(parseIndexList('2, 0,2')).toEqual([0, 2]);
    expect(parseIndexList([3, 1])).toEqual([1, 3]);
  });
  it('yaroqsiz qiymatni rad etadi', () => {
    expect(parseIndexList('a,1')).toBeNull();
    expect(parseIndexList('-1')).toBeNull();
    expect(parseIndexList('9')).toBeNull();
    expect(parseIndexList(5)).toBeNull();
  });
  it('bo‘sh qator bo‘sh ro‘yxat beradi', () => {
    expect(parseIndexList('')).toEqual([]);
    expect(formatIndexList([2, 0])).toBe('0,2');
  });
});

describe('splitAlternatives', () => {
  it('| bo‘yicha ajratadi, "/" ga tegmaydi', () => {
    expect(splitAlternatives(' color | colour ')).toEqual(['color', 'colour']);
    expect(splitAlternatives('1/2')).toEqual(['1/2']);
    expect(splitAlternatives(' | ')).toEqual([]);
  });
});

describe('isCorrect', () => {
  it('multi: to‘plam tengligi (tartib muhim emas), qisman javob xato', () => {
    const multi = q({ kind: 'multi', options: ['a', 'b', 'c', 'd'], answer: '0,2' });
    expect(isCorrect(multi, '2,0')).toBe(true);
    expect(isCorrect(multi, '0')).toBe(false);
    expect(isCorrect(multi, '0,1,2')).toBe(false);
    expect(isCorrect(multi, undefined)).toBe(false);
    expect(isCorrect(multi, 0)).toBe(false);
  });
  it('multi: kaliti buzuq bo‘lsa hech kim to‘g‘ri javob bermaydi', () => {
    expect(isCorrect(q({ kind: 'multi', answer: null }), '')).toBe(false);
    expect(isCorrect(q({ kind: 'multi', answer: '1' }), '1')).toBe(false);
  });
  it('short: muqobillardan biri yetarli, harf registri va bo‘shliq e‘tiborsiz', () => {
    const short = q({ answer: 'color|colour' });
    expect(isCorrect(short, '  COLOUR ')).toBe(true);
    expect(isCorrect(short, 'colors')).toBe(false);
    expect(isCorrect(short, '')).toBe(false);
    expect(isCorrect(q({ answer: '' }), '')).toBe(false);
  });
  it('mcq o‘zgarmagan', () => {
    expect(isCorrect(q({ kind: 'mcq', correctIndex: 1 }), 1)).toBe(true);
    expect(isCorrect(q({ kind: 'mcq', correctIndex: 1 }), '1')).toBe(false);
  });
  it('ball hisobi multi va muqobilni hisobga oladi', () => {
    const snapshot = { paperId: 1, title: 't', kind: 'mock', subject: 's', durationMin: null, sections: [{ id: 1, skill: 'reading', title: '', instructions: '', passage: '', questions: [
      q({ id: 1, kind: 'multi', options: ['a', 'b', 'c'], answer: '0,1', points: 2 }), q({ id: 2, answer: 'a|b', points: 1 }) ] }] };
    expect(scoreSitting(snapshot, { '1': '1,0', '2': 'B' })).toMatchObject({ score: 3, maxScore: 3 });
    expect(scoreSitting(snapshot, { '1': '0', '2': 'c' })).toMatchObject({ score: 0, maxScore: 3 });
  });
});

describe('normalizeQuestion: multi', () => {
  const base = { kind: 'multi', prompt: 'Choose TWO letters.', options: ['a', 'b', 'c', 'd'], answer: '0,2' };
  it('to‘g‘ri savolni saqlaydi', () => {
    expect(normalizeQuestion(base, '1-savol')).toMatchObject({ kind: 'multi', answer: '0,2', correctIndex: null });
  });
  it('bitta variant belgilangan bo‘lsa rad etadi', () => {
    expect(() => normalizeQuestion({ ...base, answer: '1' }, '1-savol')).toThrow(BadRequestException);
    expect(() => normalizeQuestion({ ...base, answer: '' }, '1-savol')).toThrow(BadRequestException);
  });
  it('variantdan tashqaridagi indeksni rad etadi', () => {
    expect(() => normalizeQuestion({ ...base, answer: '0,5' }, '1-savol')).toThrow(BadRequestException);
  });
  it('qoralamada chala saqlanadi, to‘g‘ri qismi qoladi', () => {
    expect(normalizeQuestion({ ...base, answer: '1' }, '1-savol', false, true)).toMatchObject({ kind: 'multi', answer: '1' });
    expect(normalizeQuestion({ ...base, answer: undefined }, '1-savol', false, true)).toMatchObject({ answer: null });
  });
});
