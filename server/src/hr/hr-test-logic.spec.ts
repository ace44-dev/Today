import { describe, expect, it } from 'vitest';
import { buildItems, computeLevel, gradeTest, isPeriodicDue, pickQuestions, shuffle, type BankQuestion, type TestItem } from './hr-test-logic.js';

const seeded = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
const bank = (level: string | null, from: number, count: number): BankQuestion[] =>
  Array.from({ length: count }, (_, i) => ({ id: from + i, level, text: `Q${from + i}`, options: ['a', 'b', 'c', 'd'], correct: 1 }));

describe('pickQuestions', () => {
  it('bankdan ko\'p so\'ralsa bankcha oladi, takror yo\'q', () => {
    const picked = pickQuestions(bank(null, 1, 4), 10, new Set());
    expect(picked).toHaveLength(4);
    expect(new Set(picked.map((q) => q.id)).size).toBe(4);
  });
  it('daraja bo\'yicha teng taqsimlaydi', () => {
    const all = [...bank('A1', 1, 10), ...bank('B1', 100, 10), ...bank('C1', 200, 10)];
    const picked = pickQuestions(all, 6, new Set(), seeded(7));
    const count = (l: string) => picked.filter((q) => q.level === l).length;
    expect([count('A1'), count('B1'), count('C1')]).toEqual([2, 2, 2]);
  });
  it('avval ko\'rilmagan savollarni oladi', () => {
    const all = bank(null, 1, 6);
    const picked = pickQuestions(all, 3, new Set([1, 2, 3]), seeded(3));
    expect(picked.every((q) => q.id > 3)).toBe(true);
  });
  it('har chaqiruvda har xil tartib (tasodifiy)', () => {
    const all = bank(null, 1, 30);
    const a = pickQuestions(all, 10, new Set(), seeded(1)).map((q) => q.id).join();
    const b = pickQuestions(all, 10, new Set(), seeded(2)).map((q) => q.id).join();
    expect(a).not.toBe(b);
  });
});

describe('buildItems / gradeTest', () => {
  it('to\'g\'ri javob aralashgan variantlarda ham to\'g\'ri indeksga ko\'chadi', () => {
    const items = buildItems(bank(null, 1, 20), seeded(5));
    for (const item of items) expect(item.options[item.correct]).toBe('b');
    expect(items.some((item) => item.correct !== 1)).toBe(true);
  });
  it('foiz hisoblanadi, javobsiz savol noto\'g\'ri', () => {
    const items: TestItem[] = [0, 1, 2, 3, 0].map((c, i) => ({ qid: i, level: null, text: 'q', options: ['a', 'b', 'c', 'd'], correct: c }));
    expect(gradeTest(items, [0, 1, 2, null, 3])).toEqual({ correct: 3, total: 5, percent: 60 });
    expect(gradeTest([], [])).toEqual({ correct: 0, total: 0, percent: 0 });
  });
  it('shuffle elementlarni yo\'qotmaydi', () => {
    expect(shuffle([1, 2, 3, 4, 5], seeded(9)).sort()).toEqual([1, 2, 3, 4, 5]);
  });
});

describe('computeLevel', () => {
  const items: TestItem[] = [
    { qid: 1, level: 'A1', text: '', options: [], correct: 0 }, { qid: 2, level: 'A1', text: '', options: [], correct: 0 },
    { qid: 3, level: 'B1', text: '', options: [], correct: 0 }, { qid: 4, level: 'B1', text: '', options: [], correct: 0 },
    { qid: 5, level: 'C1', text: '', options: [], correct: 0 }, { qid: 6, level: 'C1', text: '', options: [], correct: 0 },
  ];
  it('foizga yetgan eng yuqori ketma-ket daraja', () => {
    expect(computeLevel(items, [0, 0, 0, 0, 1, 1], 80)).toBe('B1');
    expect(computeLevel(items, [0, 0, 0, 1, 0, 0], 80)).toBe('A1');
    expect(computeLevel(items, [0, 0, 0, 0, 0, 0], 80)).toBe('C1');
  });
  it('birinchi darajadan o\'tilmasa va daraja yo\'q bo\'lsa', () => {
    expect(computeLevel(items, [1, 1, 1, 1, 1, 1], 80)).toBe('A0');
    expect(computeLevel([{ qid: 1, level: null, text: '', options: [], correct: 0 }], [0], 80)).toBeNull();
  });
});

describe('isPeriodicDue', () => {
  it('interval o\'tgach', () => {
    expect(isPeriodicDue({ intervalDays: 30, lastDoneDate: '2026-11-01', hireDate: null, today: '2026-12-01' })).toBe(true);
    expect(isPeriodicDue({ intervalDays: 30, lastDoneDate: '2026-11-02', hireDate: null, today: '2026-12-01' })).toBe(false);
  });
  it('oxirgi test bo\'lmasa ishga kirgan sanadan, hech narsa bo\'lmasa darhol', () => {
    expect(isPeriodicDue({ intervalDays: 10, lastDoneDate: null, hireDate: '2026-12-15', today: '2026-12-21' })).toBe(false);
    expect(isPeriodicDue({ intervalDays: 10, lastDoneDate: null, hireDate: null, today: '2026-12-21' })).toBe(true);
  });
  it('interval o\'chiq bo\'lsa hech qachon', () => {
    expect(isPeriodicDue({ intervalDays: null, lastDoneDate: null, hireDate: null, today: '2026-12-21' })).toBe(false);
  });
});
