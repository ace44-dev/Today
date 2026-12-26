import { describe, expect, it } from 'vitest';
import { canEndLesson, canStartLesson, isIsoDate, lessonFine, lessonLateMinutes, lessonState, missedSweepDue, prevEndBefore, slotsForDay } from './teacher-lesson-logic.js';

const t = (hh: number, mm = 0) => hh * 60 + mm;

describe('lessonLateMinutes', () => {
  it('is 0 when pressed on time or early', () => {
    expect(lessonLateMinutes(t(9), t(8, 52), null)).toBe(0);
    expect(lessonLateMinutes(t(9), t(9), null)).toBe(0);
  });
  it('counts every late minute', () => {
    expect(lessonLateMinutes(t(9), t(9, 25), null)).toBe(25);
  });
  it('gives 10 free minutes after a back-to-back lesson', () => {
    expect(lessonLateMinutes(t(10), t(10, 25), t(10))).toBe(15);
    expect(lessonLateMinutes(t(10), t(10, 7), t(9, 55))).toBe(0);
  });
  it('no free minutes when the previous lesson ended long before', () => {
    expect(lessonLateMinutes(t(10), t(10, 25), t(9, 30))).toBe(25);
  });
});

describe('lesson windows', () => {
  it('start opens 10 minutes before and closes at the end', () => {
    expect(canStartLesson(t(9), t(10, 30), t(8, 49))).toBe(false);
    expect(canStartLesson(t(9), t(10, 30), t(8, 50))).toBe(true);
    expect(canStartLesson(t(9), t(10, 30), t(10, 29))).toBe(true);
    expect(canStartLesson(t(9), t(10, 30), t(10, 30))).toBe(false);
  });
  it('end opens at the scheduled end time', () => {
    expect(canEndLesson(t(10, 30), t(10, 29))).toBe(false);
    expect(canEndLesson(t(10, 30), t(10, 30))).toBe(true);
  });
});

describe('lessonFine', () => {
  it('sums late minutes and outside finishes', () => {
    expect(lessonFine([{ lateMin: 5, outside: false }, { lateMin: 10, outside: true }], 1000, 20000)).toBe(35000);
  });
  it('is 0 when amounts are off', () => {
    expect(lessonFine([{ lateMin: 50, outside: true }], 0, 0)).toBe(0);
  });
});

describe('slotsForDay / prevEndBefore', () => {
  const groups = [
    { id: 1, schedule: [{ day_of_week: 2, start_time: '09:00', end_time: '10:30' }, { day_of_week: 4, start_time: '14:00', end_time: '15:00' }] },
    { id: 2, schedule: [{ day_of_week: 2, start_time: '10:40', end_time: '12:00' }] },
    { id: 3, schedule: null },
  ];
  it('lists only the given weekday, sorted by start', () => {
    expect(slotsForDay(groups, 2)).toEqual([
      { groupId: 1, startTime: '09:00', endTime: '10:30', startMin: t(9), endMin: t(10, 30) },
      { groupId: 2, startTime: '10:40', endTime: '12:00', startMin: t(10, 40), endMin: t(12) },
    ]);
    expect(slotsForDay(groups, 6)).toEqual([]);
  });
  it('finds the end of the latest earlier lesson of the same teacher', () => {
    const slots = slotsForDay(groups, 2);
    expect(prevEndBefore(slots, t(10, 40))).toBe(t(10, 30));
    expect(prevEndBefore(slots, t(9))).toBeNull();
  });
});

describe('lessonState', () => {
  const slot = { startMin: t(9), endMin: t(10, 30) };
  it('is upcoming before the start window and ready inside it', () => {
    expect(lessonState(slot, null, t(8, 40), true)).toBe('upcoming');
    expect(lessonState(slot, null, t(8, 50), true)).toBe('ready');
  });
  it('is running after start, can end after the end time, ended when closed', () => {
    const started = { startedAt: 'x', endedAt: null, missed: false };
    expect(lessonState(slot, started, t(9, 30), true)).toBe('running');
    expect(lessonState(slot, started, t(10, 30), true)).toBe('can_end');
    expect(lessonState(slot, { ...started, endedAt: 'y' }, t(11), true)).toBe('ended');
  });
  it('is missed when never started and the end passed, or flagged missed', () => {
    expect(lessonState(slot, null, t(10, 31), true)).toBe('missed');
    expect(lessonState(slot, { startedAt: null, endedAt: null, missed: true }, t(11), true)).toBe('missed');
  });
  it('a past day with no record is no_record, not missed', () => {
    expect(lessonState(slot, null, t(8), false)).toBe('no_record');
  });
  it('a past day that was started but not ended stays not_ended', () => {
    expect(lessonState(slot, { startedAt: 'x', endedAt: null, missed: false }, t(8), false)).toBe('not_ended');
  });
});

describe('missedSweepDue', () => {
  it("faqat yaqinda (oxirgi 60 daqiqada) tugagan darslar: kun o'rtasida qo'shilgan eski vaqt jarima bermaydi", () => {
    const slots = [{ endMin: t(9) }, { endMin: t(14, 30) }, { endMin: t(16) }];
    expect(missedSweepDue(slots, t(15)).map((s) => s.endMin)).toEqual([t(14, 30)]);
    expect(missedSweepDue([{ endMin: t(14) }], t(15))).toEqual([{ endMin: t(14) }]);
  });
});

describe('isIsoDate', () => {
  it("haqiqiy sana bo'lishi kerak", () => {
    expect(isIsoDate('2026-12-26')).toBe(true);
    expect(isIsoDate('2026-13-45')).toBe(false);
    expect(isIsoDate('2026-02-30')).toBe(false);
    expect(isIsoDate('abc')).toBe(false);
  });
});
