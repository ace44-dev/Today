import { describe, expect, it } from 'vitest';
import { checkQuestion } from './hr-test-papers.service.js';
import { buildItems } from './hr-test-logic.js';

const q = (over: Partial<Parameters<typeof checkQuestion>[0]> = {}) => ({ text: 'Savol?', options: ['a', 'b', 'c'], correct: 1, ...over });

describe('checkQuestion', () => {
  it('to\'g\'ri savolni qabul qiladi', () => expect(checkQuestion(q(), 0)).toBeNull());
  it('to\'g\'ri javob oraliqdan tashqarida bo\'lsa xato', () => expect(checkQuestion(q({ correct: 3 }), 2)).toContain('3-savol'));
  it('takror variantlarni rad etadi', () => expect(checkQuestion(q({ options: ['A', 'a'] }), 0)).toContain('farq'));
});

describe('buildItems rasm va izoh', () => {
  it('rasm va izohni saqlaydi', () => {
    const [item] = buildItems([{ id: 7, level: null, text: 'x?', options: ['a', 'b'], correct: 0, imageUrl: '/u/a.png', explanation: 'chunki' }], () => 0.5);
    expect(item.qid).toBe(7); expect(item.imageUrl).toBe('/u/a.png'); expect(item.explanation).toBe('chunki');
    expect(item.options[item.correct]).toBe('a');
  });
});
