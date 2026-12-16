import { describe, expect, it } from 'vitest';
import { COURSES } from '../students/courses.js';
import { EXAM_SUBJECTS, canonicalSubject } from './exam-subjects.js';

describe('exam subjects', () => {
  it('every exam subject of a course is selectable for papers', () => {
    const missing = [...new Set(COURSES.flatMap((course) => course.subjects))].filter((subject) => !(EXAM_SUBJECTS as readonly string[]).includes(subject));
    expect(missing).toEqual([]);
  });

  it('has no subject without a course (qabulda yo\'q fan imtihonda ham bo\'lmaydi)', () => {
    const fromCourses = new Set(COURSES.flatMap((course) => course.subjects));
    const extra = (EXAM_SUBJECTS as readonly string[]).filter((subject) => !fromCourses.has(subject));
    expect(extra).toEqual([]);
  });

  it('normalizes case and spacing to the listed name', () => {
    expect(canonicalSubject('  matematika ')).toBe('Matematika');
    expect(canonicalSubject('INGLIZ   TILI')).toBe('Ingliz tili');
  });

  it('keeps unknown subjects as typed', () => {
    expect(canonicalSubject('Astronomiya')).toBe('Astronomiya');
  });
});
