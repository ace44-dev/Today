import { describe, expect, it } from 'vitest';
import { examLevel } from './hr-exam-levels.js';

describe('examLevel', () => {
  it('Ingliz tili: 75 ballik CEFR chegaralari', () => {
    expect(examLevel('Ingliz tili', 75, 75)?.level).toBe('C1');
    expect(examLevel('Ingliz tili', 65, 75)?.level).toBe('C1');
    expect(examLevel('Ingliz tili', 64, 75)?.level).toBe('B2');
    expect(examLevel('Ingliz tili', 51, 75)?.level).toBe('B2');
    expect(examLevel('Ingliz tili', 38, 75)?.level).toBe('B1');
    expect(examLevel('Ingliz tili', 37, 75)?.level).toBe('B1 dan past');
    expect(examLevel('Ingliz tili', 29, 35)?.points).toBe('62 / 75');
  });
  it('IELTS: xom ballni band ga o‘giradi', () => {
    expect(examLevel('IELTS', 40, 40)?.level).toBe('9');
    expect(examLevel('IELTS', 30, 40)?.level).toBe('7');
    expect(examLevel('IELTS', 18, 40)?.level).toBe('5.5');
    expect(examLevel('IELTS', 1, 40)?.level).toBe('2');
  });
  it('Koreys tili: TOPIK II 300 ball chegaralari', () => {
    expect(examLevel('Koreys tili', 230, 300)?.level).toBe('6-daraja');
    expect(examLevel('Koreys tili', 150, 300)?.level).toBe('4-daraja');
    expect(examLevel('Koreys tili', 100, 300)?.level).toBe('Daraja berilmaydi');
  });
  it('Nemis tili: 60 % dan o‘tadi', () => {
    expect(examLevel('Nemis tili', 95, 100)?.level).toBe('B1 · Sehr gut');
    expect(examLevel('Nemis tili', 60, 100)?.level).toBe('B1 · Bestanden');
    expect(examLevel('Nemis tili', 59, 100)?.level).toBe('Nicht bestanden');
  });
  it('Milliy sertifikat fanlari: harf darajasi', () => {
    expect(examLevel('Tarix', 72, 75)?.level).toBe('A+');
    expect(examLevel('Ona tili va adabiyoti', 46, 75)?.level).toBe('C');
    expect(examLevel('Kimyo', 40, 75)?.level).toBe('Sertifikat berilmaydi');
  });
  it('boshqa tillar: umumiy CEFR; noto‘g‘ri kirishda null', () => {
    expect(examLevel('Turk tili', 90, 100)?.level).toBe('C1');
    expect(examLevel('Turk tili', 20, 100)?.level).toBe('A1 dan past');
    expect(examLevel('Turk tili', 5, 0)).toBeNull();
  });
});
