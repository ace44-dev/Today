import { describe, expect, it } from 'vitest';
import { mergeQuestions, normalizeAiQuestion, parseSheetRows, stripOptionLabel } from './hr-test-import-logic.js';

describe('normalizeAiQuestion', () => {
  const ok = { text: 'Poytaxt qaysi?', options: ['A) Toshkent', 'B) Samarqand', 'C) Buxoro'], correctIndex: 0, confidence: 0.9, answerFromDocument: true };
  it('variant harflarini olib tashlaydi va to\'g\'ri savolni qabul qiladi', () => {
    const q = normalizeAiQuestion(ok);
    expect(q?.options).toEqual(['Toshkent', 'Samarqand', 'Buxoro']);
    expect(q?.needsReview).toBe(false);
  });
  it('javobni AI o\'zi topgan yoki ishonch past bo\'lsa tekshirishga qo\'yadi', () => {
    expect(normalizeAiQuestion({ ...ok, answerFromDocument: false })?.needsReview).toBe(true);
    expect(normalizeAiQuestion({ ...ok, confidence: 0.4 })?.needsReview).toBe(true);
  });
  it('yaroqsizlarni rad etadi', () => {
    expect(normalizeAiQuestion({ ...ok, correctIndex: 5 })).toBeNull();
    expect(normalizeAiQuestion({ ...ok, truncated: true })).toBeNull();
    expect(normalizeAiQuestion({ ...ok, options: ['faqat bitta'] })).toBeNull();
    expect(normalizeAiQuestion({ ...ok, text: 'ab' })).toBeNull();
  });
  it('takror variantni birlashtirib, to\'g\'ri javobni ko\'chiradi', () => {
    const q = normalizeAiQuestion({ ...ok, options: ['bir', 'Bir', 'ikki'], correctIndex: 2 });
    expect(q?.options).toEqual(['bir', 'ikki']); expect(q?.correct).toBe(1);
  });
  it('darajani faqat CEFR bo\'lsa oladi', () => {
    expect(normalizeAiQuestion({ ...ok, level: 'b1' })?.level).toBe('B1');
    expect(normalizeAiQuestion({ ...ok, level: 'zo\'r' })?.level).toBeNull();
  });
});

describe('mergeQuestions', () => {
  const q = (text: string) => ({ text, options: ['a', 'b'], correct: 0, level: null, explanation: null, needsReview: false });
  it('takror savollarni tashlaydi', () => expect(mergeQuestions([[q('Birinchi?'), q('Ikkinchi?')], [q('birinchi'), q('Uchinchi?')]]).map((x) => x.text)).toEqual(['Birinchi?', 'Ikkinchi?', 'Uchinchi?']));
  it('chegarani hurmat qiladi', () => expect(mergeQuestions([[q('Bir?'), q('Ikki?'), q('Uch?')]], 2)).toHaveLength(2));
});

describe('parseSheetRows', () => {
  it('sarlavhali jadvalni ustun nomidan o\'qiydi', () => {
    const r = parseSheetRows([
      ['Savol', 'A', 'B', 'C', 'To\'g\'ri javob', 'Daraja', 'Izoh'],
      ['2+2 nechchi?', '3', '4', '5', 'B', 'A1', 'Oddiy qo\'shish'],
      ['Buyuk shahar?', 'Roma', 'Parij', 'Berlin', 'Parij', '', ''],
      ['Xato qator', 'a', 'b', '', 'Z', '', ''],
    ]);
    expect(r.skipped).toBe(1);
    expect(r.questions[0]).toMatchObject({ text: '2+2 nechchi?', options: ['3', '4', '5'], correct: 1, level: 'A1', explanation: 'Oddiy qo\'shish' });
    expect(r.questions[1].correct).toBe(1);
  });
  it('sarlavhasiz jadvalda 1-ustun savol, 2..5 variant, 6-ustun javob', () => {
    const r = parseSheetRows([['Rang?', 'qizil', 'ko\'k', 'yashil', 'sariq', '2']]);
    expect(r.questions[0]).toMatchObject({ options: ['qizil', 'ko\'k', 'yashil', 'sariq'], correct: 1 });
  });
  it('bo\'sh jadval', () => expect(parseSheetRows([])).toEqual({ questions: [], skipped: 0 }));
});

describe('stripOptionLabel', () => {
  it('harf va raqam belgilarini oladi', () => {
    expect(stripOptionLabel('A) Bir')).toBe('Bir'); expect(stripOptionLabel('b. Ikki')).toBe('Ikki'); expect(stripOptionLabel('3- Uch')).toBe('Uch');
    expect(stripOptionLabel('Aprel')).toBe('Aprel');
  });
});

describe('parseSheetRows: bo\'sh variant ustuni', () => {
  it('harf javobni bo\'sh ustunlar tashlanishidan oldin topadi', () => {
    const rows = [['Savol', 'A', 'B', 'C', 'D', "To'g'ri javob"], ['Qaysi biri?', 'bir', '', 'uch', 'tort', 'C'], ['Yana biri?', 'bir', '', 'uch', 'tort', 'D']];
    const r = parseSheetRows(rows);
    expect(r.questions.map((q) => q.options[q.correct])).toEqual(['uch', 'tort']);
    expect(r.skipped).toBe(0);
  });
  it("javob bo'sh ustunga ko'rsatsa qatorni tashlaydi", () => {
    const r = parseSheetRows([['Savol', 'A', 'B', 'C', 'D', "To'g'ri javob"], ['Qaysi biri?', 'bir', '', 'uch', 'tort', 'B']]);
    expect(r.questions).toHaveLength(0);
    expect(r.skipped).toBe(1);
  });
});
