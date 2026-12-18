import { describe, expect, it, vi } from 'vitest';
import { cleanSubjectName, subjectSlug } from './exam-subjects.js';
import { ExamSubjectsService, type ExamSubject } from './exam-subjects.service.js';

const row = (id: number, name: string, slug: string, kind: ExamSubject['kind'] = 'language', isActive = true): ExamSubject => ({ id, name, slug, kind, sort: id * 10, isActive });

function service(rows: ExamSubject[], extra: Record<string, unknown> = {}) {
  const query = vi.fn(async (sql: string, params?: unknown[]) => {
    if (sql.startsWith('SELECT id, name, slug')) return rows;
    if (sql.includes('MAX(sort)')) return [{ next: 130 }];
    if (sql.startsWith('INSERT INTO exam_subjects')) return [{ id: 99, name: params![0], slug: params![1], kind: params![2], sort: params![3], isActive: true }];
    if (sql.includes('SELECT name FROM exam_subjects')) return extra.subject ? [extra.subject] : [];
    if (sql.includes('papers')) return [extra.used ?? { papers: 0, questions: 0, courses: 0 }];
    return [];
  });
  return { svc: new ExamSubjectsService({ query } as never), query };
}

describe('exam subjects', () => {
  it('normalizes case and spacing to the listed name', async () => {
    const { svc } = service([row(1, 'Matematika', 'matematika', 'school'), row(2, 'Ingliz tili', 'ingliz-tili')]);
    expect(await svc.canonical('  matematika ')).toBe('Matematika');
    expect(await svc.canonical('INGLIZ   TILI')).toBe('Ingliz tili');
  });

  it('keeps unknown subjects as typed (eski varaqlar buzilmaydi)', async () => {
    const { svc } = service([row(1, 'Matematika', 'matematika', 'school')]);
    expect(await svc.canonical('Astronomiya')).toBe('Astronomiya');
  });

  it('lists only active subjects unless asked for all', async () => {
    const { svc } = service([row(1, 'Matematika', 'matematika', 'school'), row(2, 'Eski fan', 'eski-fan', 'school', false)]);
    expect((await svc.list()).map((item) => item.name)).toEqual(['Matematika']);
    expect(await svc.list(true)).toHaveLength(2);
  });

  it('creates a subject with a unique slug at the end of the order', async () => {
    const { svc, query } = service([row(1, 'Koreys tili', 'koreys-tili')]);
    const created = await svc.create({ name: '  Fransuz   tili ' });
    expect(created.name).toBe('Fransuz tili');
    expect(created.slug).toBe('fransuz-tili');
    const insert = query.mock.calls.find(([sql]) => String(sql).startsWith('INSERT'))!;
    expect(insert[1]).toEqual(['Fransuz tili', 'fransuz-tili', 'any', 130]);
  });

  it('rejects a duplicate name regardless of case', async () => {
    const { svc } = service([row(1, 'Koreys tili', 'koreys-tili')]);
    await expect(svc.create({ name: 'koreys  TILI' })).rejects.toThrow('avvaldan bor');
  });

  it('refuses to delete a subject that is in use, with the counts', async () => {
    const { svc } = service([], { subject: { name: 'Matematika' }, used: { papers: 2, questions: 40, courses: 1 } });
    await expect(svc.remove(1)).rejects.toThrow(/varaq \(2\), savol \(40\) yoki kurs \(1\)/);
  });

  it('deletes an unused subject', async () => {
    const { svc } = service([], { subject: { name: 'Bo‘sh fan' } });
    await expect(svc.remove(5)).resolves.toEqual({ ok: true });
  });

  it('slug drops diacritics and punctuation', () => {
    expect(subjectSlug('Şerzod Öktamov-2')).toBe('serzod-oktamov-2');
    expect(subjectSlug('Rus tili (razgovor)')).toBe('rus-tili-razgovor');
    expect(subjectSlug('???')).toBe('fan');
    expect(cleanSubjectName('  a   b ')).toBe('a b');
  });
});
