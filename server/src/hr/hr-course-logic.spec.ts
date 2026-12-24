import { describe, expect, it } from 'vitest';
import { cleanFiles, cleanQuestions, daysLeftText, gradeAnswers, lessonDone, pickExamItems, shouldAnnounce, unlockedFlags } from './hr-course-logic.js';

describe('hr kurs mantig‘i', () => {
  it('savollarni tekshiradi', () => {
    expect(cleanQuestions([{ text: ' 2+2? ', options: ['3', '4'], correct: 1 }], 5)).toEqual([{ text: '2+2?', options: ['3', '4'], correct: 1 }]);
    expect(() => cleanQuestions([{ text: 'a', options: ['x'], correct: 0 }], 5)).toThrow('2 tadan');
    expect(() => cleanQuestions([{ text: 'a', options: ['x', 'y'], correct: 2 }], 5)).toThrow('tö‘g‘ri javob');
    expect(() => cleanQuestions([{ text: '', options: ['x', 'y'], correct: 0 }], 5)).toThrow('matni');
  });

  it('faqat yuklangan PDF va rasm', () => {
    expect(cleanFiles([{ url: '/uploads/a.pdf' }])).toEqual([{ url: '/uploads/a.pdf', name: 'Hujjat (PDF)' }]);
    expect(cleanFiles([{ url: '/uploads/b.JPG', name: 'Sxema' }])[0].name).toBe('Sxema');
    expect(() => cleanFiles([{ url: 'https://x.uz/a.pdf' }])).toThrow();
  });

  it('baholaydi', () => {
    const q = [{ text: 'a', options: ['1', '2'], correct: 1 }, { text: 'b', options: ['1', '2'], correct: 0 }];
    expect(gradeAnswers(q, [1, 1])).toMatchObject({ correct: 1, total: 2, percent: 50 });
    expect(gradeAnswers([], []).percent).toBe(100);
  });

  it('imtihon savollarini aralashtirib kerakli sonini oladi', () => {
    const q = Array.from({ length: 10 }, (_, i) => ({ text: String(i), options: ['a', 'b'], correct: 0 }));
    expect(pickExamItems(q, 4)).toHaveLength(4);
    expect(pickExamItems(q, null)).toHaveLength(10);
  });

  it('darslar ketma-ket ochiladi', () => {
    expect(lessonDone({ hasVideo: true, quizCount: 2 }, { watched: true, quizAttempts: 0 })).toBe(false);
    expect(lessonDone({ hasVideo: true, quizCount: 0 }, { watched: true, quizAttempts: 0 })).toBe(true);
    expect(lessonDone({ hasVideo: false, quizCount: 0 }, { watched: false, quizAttempts: 0 })).toBe(false);
    expect(unlockedFlags([true, false, false])).toEqual([true, true, false]);
  });

  it('e‘lon vaqti', () => {
    expect(shouldAnnounce('2026-12-30', 3, '2026-12-26')).toBe(false);
    expect(shouldAnnounce('2026-12-30', 3, '2026-12-27')).toBe(true);
    expect(shouldAnnounce('2026-12-30', 3, '2026-12-31')).toBe(false);
    expect(daysLeftText('2026-12-30', '2026-12-29')).toBe('ertaga');
    expect(daysLeftText('2026-12-30', '2026-12-30')).toBe('bugun');
  });
});
