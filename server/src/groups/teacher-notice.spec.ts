import { describe, expect, it } from 'vitest';
import { buildTeacherNotice } from './teacher-notice.js';

const base = { groupName: 'Mat-2', subject: 'Matematika', level: 2, studentName: 'Ali Valiyev', grade: '9-sinf' };

describe('buildTeacherNotice', () => {
  it('lists score, levels, weak topics and wrong questions for the group subject only', () => {
    const notice = buildTeacherNotice({
      ...base,
      results: [
        {
          subject: 'Matematika', score: 22, total: 30, reached_level: 2, completed_at: '',
          analysis: {
            levels: [{ level: 1, correct: 10, total: 10 }, { level: 2, correct: 7, total: 10 }, { level: 3, correct: 5, total: 10 }],
            topics: [{ topic: 'Kasrlar', correct: 1, total: 4 }, { topic: 'Tenglamalar', correct: 5, total: 5 }],
            wrong: ['2+2?'],
          },
        },
        { subject: 'Fizika', score: 10, total: 30, reached_level: 1, completed_at: '' },
      ],
    });
    expect(notice.title).toBe('Guruhingizga yangi o‘quvchi: Ali Valiyev');
    expect(notice.body).toContain('Guruh: Mat-2 (Matematika, 2-daraja)');
    expect(notice.body).toContain('Matematika: 22/30 (73%), 2-darajagacha yetdi.');
    expect(notice.body).toContain('1-daraja 10/10, 2-daraja 7/10, 3-daraja 5/10');
    expect(notice.body).toContain('Zaif mavzular: Kasrlar (1/4)');
    expect(notice.body).not.toContain('Tenglamalar');
    expect(notice.body).toContain('«2+2?»');
    expect(notice.body).not.toContain('Fizika');
  });

  it('handles missing results and old tests without analysis', () => {
    expect(buildTeacherNotice({ ...base, results: [] }).body).toContain('Test natijasi yo‘q.');
    const old = buildTeacherNotice({ ...base, results: [{ subject: 'Matematika', score: 3, total: 30, reached_level: 1, completed_at: '' }] });
    expect(old.body).toContain('Mavzu bo‘yicha tafsilot yo‘q');
  });
});
