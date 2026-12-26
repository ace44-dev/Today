import { describe, expect, it } from 'vitest';
import { allocateTopics, lessonOfQid, lessonQid, probationProgress, weakTopics } from './hr-probation-logic.js';

describe('probationProgress', () => {
  it('counts demo money down day by day', () => {
    expect(probationProgress({ days: 7, paidDays: 3, dailyPay: 100_000 })).toEqual({ daysLeft: 4, demoTotal: 700_000, demoPaid: 300_000, demoLeft: 400_000, finished: false });
  });
  it('is finished when all days are paid (never negative)', () => {
    expect(probationProgress({ days: 5, paidDays: 6, dailyPay: 50_000 })).toEqual({ daysLeft: 0, demoTotal: 250_000, demoPaid: 250_000, demoLeft: 0, finished: true });
  });
});

describe('allocateTopics', () => {
  const plan = [{ paperId: 1, count: 5, available: 20 }, { paperId: 2, count: 5, available: 20 }];
  it('keeps the plan when there are no weak topics', () => {
    expect(allocateTopics(plan, new Map())).toEqual([{ paperId: 1, count: 5 }, { paperId: 2, count: 5 }]);
  });
  it('moves questions to the weak topic but keeps the total and at least 1 each', () => {
    const r = allocateTopics(plan, new Map([[2, 0.8]]));
    expect(r.reduce((s, x) => s + x.count, 0)).toBe(10);
    expect(r.find((x) => x.paperId === 2)!.count).toBeGreaterThan(5);
    expect(r.find((x) => x.paperId === 1)!.count).toBeGreaterThanOrEqual(1);
  });
  it('never asks more than a topic has', () => {
    const r = allocateTopics([{ paperId: 1, count: 8, available: 20 }, { paperId: 2, count: 2, available: 3 }], new Map([[2, 1]]));
    expect(r.find((x) => x.paperId === 2)!.count).toBe(3);
    expect(r.reduce((s, x) => s + x.count, 0)).toBe(10);
  });
  it('drops topics with nothing available and caps counts', () => {
    expect(allocateTopics([{ paperId: 1, count: 4, available: 2 }, { paperId: 3, count: 2, available: 0 }], new Map())).toEqual([{ paperId: 1, count: 2 }]);
  });
});

describe('weakTopics', () => {
  const item = (qid: number, correct = 0) => ({ qid, level: null, text: 'q', options: ['a', 'b'], correct });
  it('gives each topic its share of wrong answers from earlier probation tests', () => {
    const tests = [{ items: [item(1), item(2), item(3), item(4)], answers: [0, 1, 1, 0] }];
    const paperOf = new Map([[1, 10], [2, 10], [3, 20], [4, 20]]);
    const weak = weakTopics(tests as never, paperOf);
    expect(weak.get(10)).toBe(0.5);
    expect(weak.get(20)).toBe(0.5);
  });
  it('is empty without earlier tests', () => {
    expect(weakTopics([], new Map()).size).toBe(0);
  });
});

describe('lessonQid / lessonOfQid', () => {
  it('yo\'riqnoma darsi savoli manfiy qid oladi va darsga qaytariladi', () => {
    expect(lessonQid(7, 0)).toBe(-7001);
    expect(lessonQid(7, 49)).toBe(-7050);
    expect(lessonOfQid(lessonQid(7, 49))).toBe(7);
    expect(lessonOfQid(lessonQid(123, 3))).toBe(123);
  });
  it('oddiy savol (musbat qid) darsga tegishli emas', () => {
    expect(lessonOfQid(42)).toBeUndefined();
  });
});
