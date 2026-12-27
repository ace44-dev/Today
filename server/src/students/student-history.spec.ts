import { describe, expect, it } from 'vitest';
import { sortHistory, summarizeHistory, type HistoryEvent } from './student-history.js';

const ev = (at: string, kind: HistoryEvent['kind'], extra: Partial<HistoryEvent> = {}): HistoryEvent => ({ at, kind, title: kind, detail: null, by: null, ...extra });

describe('o‘quvchi tarixi', () => {
  it('eng yangisi tepada', () => {
    const sorted = sortHistory([ev('2026-12-01T10:00:00Z', 'registered'), ev('2026-12-20T10:00:00Z', 'absent'), ev('2026-12-05T10:00:00Z', 'payment')]);
    expect(sorted.map((e) => e.kind)).toEqual(['absent', 'payment', 'registered']);
  });
  it('xulosa: izohsiz qoldirilgan kunlar, support, yiqilgan testlar va to‘lov', () => {
    const s = summarizeHistory([
      ev('2026-12-10T10:00:00Z', 'absent', { contactNote: 'Onasi: kasal' }),
      ev('2026-12-12T10:00:00Z', 'absent', { contactNote: null }),
      ev('2026-12-13T10:00:00Z', 'late'),
      ev('2026-12-14T10:00:00Z', 'makeup', { makeupStatus: 'done' }),
      ev('2026-12-15T10:00:00Z', 'makeup', { makeupStatus: 'open' }),
      ev('2026-12-15T11:00:00Z', 'makeup', { makeupStatus: 'cancelled' }),
      ev('2026-12-16T10:00:00Z', 'topic_test', { passed: false }),
      ev('2026-12-17T10:00:00Z', 'exam', { passed: true }),
      ev('2026-12-02T10:00:00Z', 'payment', { amount: 400000 }),
      ev('2026-12-09T10:00:00Z', 'payment', { amount: 100000 }),
      ev('2026-11-28T10:00:00Z', 'sale'),
    ]);
    expect(s).toEqual({ absent: 2, late: 1, contacted: 1, notContacted: 1, makeupTotal: 2, makeupDone: 1, salesCalls: 1, testsFailed: 1, paid: 500000, lastPaymentAt: '2026-12-09T10:00:00Z' });
  });
});
