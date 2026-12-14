import { describe, expect, it } from 'vitest';
import { buildJourney, OVERDUE_DAYS, type JourneyInput } from './journey.js';

const NOW = new Date('2026-12-20T12:00:00Z');
const base: JourneyInput = {
  createdAt: '2026-12-10T09:00:00Z', registeredByName: 'Menejer', status: 'waiting', subjects: ['Ingliz tili'],
  testResults: [], dealStatus: 'pending', dealNote: '', dealAt: null, dealByName: null,
  groups: [], joinedAt: null, firstLessonAt: null, firstPaymentAt: null,
};
const keys = (j: ReturnType<typeof buildJourney>) => j.steps.map((s) => `${s.key}:${s.state}`).join(' ');

describe('buildJourney', () => {
  it('yangi o‘quvchi: anketa bajarilgan, imtihon joriy qadam', () => {
    const j = buildJourney(base, NOW);
    expect(keys(j)).toBe('intake:done exam:current deal:waiting group:waiting firstLesson:waiting firstPayment:waiting');
    expect(j.currentKey).toBe('exam');
  });

  it('imtihon 3 kundan ko‘p kutilsa kechikkan deb belgilanadi', () => {
    expect(buildJourney(base, NOW).steps[1].overdue).toBe(true);
    expect(buildJourney(base, new Date('2026-12-12T09:00:00Z')).steps[1].overdue).toBe(false);
    expect(OVERDUE_DAYS.exam).toBe(3);
  });

  it('imtihondan o‘tdi, kelishuv kutilmoqda', () => {
    const j = buildJourney({ ...base, status: 'tested', testResults: [{ subject: 'Ingliz tili', completed_at: '2026-12-18T10:00:00Z' }] }, NOW);
    expect(j.currentKey).toBe('deal');
    expect(j.steps[1].at).toBe('2026-12-18T10:00:00Z');
    expect(j.steps[2].overdue).toBe(false);
  });

  it('rad etilgan kelishuv "declined" va sababi bilan ko‘rinadi', () => {
    const j = buildJourney({ ...base, status: 'tested', dealStatus: 'declined', dealNote: 'narx qimmat', testResults: [{ subject: 'Ingliz tili', completed_at: '2026-12-18T10:00:00Z' }] }, NOW);
    expect(j.steps[2].state).toBe('declined');
    expect(j.steps[2].detail).toContain('narx qimmat');
  });

  it('kelishilgan, guruhsiz: guruh joriy, 2 kundan keyin kechikkan', () => {
    const j = buildJourney({ ...base, status: 'tested', dealStatus: 'agreed', dealAt: '2026-12-15T10:00:00Z', testResults: [{ subject: 'Ingliz tili', completed_at: '2026-12-14T10:00:00Z' }] }, NOW);
    expect(j.currentKey).toBe('group');
    expect(j.steps[3].overdue).toBe(true);
  });

  it('eski guruhlangan o‘quvchi (kelishuv yozuvi yo‘q): kelishuv bajarilgan hisoblanadi', () => {
    const j = buildJourney({ ...base, status: 'grouped', dealStatus: 'agreed', groups: [{ name: 'Ingliz A1' }], joinedAt: '2026-12-16T10:00:00Z' }, NOW);
    expect(keys(j)).toContain('deal:done group:done firstLesson:current');
    expect(j.steps[3].detail).toBe('Ingliz A1');
  });

  it('hammasi bajarilgan: joriy qadam yo‘q', () => {
    const j = buildJourney({ ...base, status: 'grouped', dealStatus: 'agreed', groups: [{ name: 'A' }], joinedAt: '2026-12-16T10:00:00Z', firstLessonAt: '2026-12-17', firstPaymentAt: '2026-12-17' }, NOW);
    expect(j.currentKey).toBeNull();
    expect(j.steps.every((s) => s.state === 'done')).toBe(true);
  });
});
