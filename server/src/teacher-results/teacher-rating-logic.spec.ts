import { describe, expect, it } from 'vitest';
import { firstAttemptGrade, groupNeedsRetake, pickTeacherOfPeriod, rankTeachers, type RatingRow } from './teacher-rating-logic.js';

describe('firstAttemptGrade', () => {
  it('50 dan past chala, 50–80 o‘rta, 80 dan yuqori a‘lo', () => {
    expect(firstAttemptGrade(49.9)).toBe('chala');
    expect(firstAttemptGrade(50)).toBe('orta');
    expect(firstAttemptGrade(80)).toBe('orta');
    expect(firstAttemptGrade(80.1)).toBe('alo');
    expect(firstAttemptGrade(null)).toBeNull();
  });
});

describe('groupNeedsRetake', () => {
  it('guruh o‘rtachasi 80 dan past bo‘lsa qayta o‘tish', () => {
    expect(groupNeedsRetake(79.9)).toBe(true);
    expect(groupNeedsRetake(80)).toBe(false);
  });
});

const row = (id: number, students: number, groups: number, avg: number | null, attempts: number): RatingRow =>
  ({ teacherId: id, fullName: `T${id}`, filialName: null, groups, students, firstAvg: avg, attempts });

describe('rankTeachers', () => {
  it('avval 1-urinish o‘rtachasi (kamida 5 urinish), keyin o‘quvchilar soni', () => {
    const ranked = rankTeachers([row(1, 40, 3, 70, 10), row(2, 20, 2, 90, 6), row(3, 60, 4, 95, 2), row(4, 50, 3, null, 0)]);
    expect(ranked.map((r) => r.teacherId)).toEqual([2, 1, 3, 4]);
    expect(ranked[0]).toMatchObject({ rank: 1, grade: 'alo' });
    expect(ranked.find((r) => r.teacherId === 3)?.grade).toBe('alo');
  });
  it('test yo‘q bo‘lsa o‘quvchi, keyin guruh soni bo‘yicha', () => {
    const ranked = rankTeachers([row(1, 10, 1, null, 0), row(2, 30, 2, null, 0), row(3, 30, 3, null, 0)]);
    expect(ranked.map((r) => r.teacherId)).toEqual([3, 2, 1]);
  });
});

describe('pickTeacherOfPeriod', () => {
  it('birinchi o‘rindagi o‘qituvchi, o‘quvchisi yo‘q bo‘lsa hech kim', () => {
    expect(pickTeacherOfPeriod(rankTeachers([row(1, 10, 1, 85, 8), row(2, 5, 1, 60, 8)]))?.teacherId).toBe(1);
    expect(pickTeacherOfPeriod(rankTeachers([row(1, 0, 0, null, 0)]))).toBeNull();
    expect(pickTeacherOfPeriod([])).toBeNull();
  });

  it('hech kimda test natijasi bo‘lmasa, o‘quvchi ko‘pligi uchun "oy o‘qituvchisi" e’lon qilinmaydi', () => {
    expect(pickTeacherOfPeriod(rankTeachers([row(1, 58, 2, null, 0), row(2, 56, 6, null, 0)]))).toBeNull();
  });
});
