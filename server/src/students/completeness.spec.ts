import { describe, expect, it } from 'vitest';
import { intakeCompleteness, type IntakeCompletenessInput } from './completeness.js';
import { COURSE_NAMES, examSubjectsOf } from './courses.js';

const full: IntakeCompletenessInput = {
  fullName: 'Ali Valiyev', phone1: '+998 90 123 45 67', birthDate: '2010-01-01', grade: '9-sinf',
  district: 'Urganch shahri', mahalla: 'Bog‘ishamol', street: 'Navoiy', houseNo: '12', school: '12-maktab',
  fatherName: 'Anvar', fatherJob: 'Haydovchi', fatherPhone: '+998 90 111 11 11',
  motherName: 'Dilnoza', motherJob: 'Shifokor', motherPhone: '+998 90 222 22 22',
  medium: "O'zbek", source: 'Telegram', courses: ['IELTS'],
};

describe('intakeCompleteness', () => {
  it('to‘liq anketa — complete', () => {
    const result = intakeCompleteness(full);
    expect(result).toMatchObject({ missing: [], level: 'complete', filled: result.total });
  });

  it('1-2 ta yetishmasa — partial', () => {
    expect(intakeCompleteness({ ...full, motherJob: '' }).level).toBe('partial');
    expect(intakeCompleteness({ ...full, motherJob: '', street: ' ' }).level).toBe('partial');
  });

  it('3 va undan ko‘p yetishmasa — poor', () => {
    const result = intakeCompleteness({ ...full, motherJob: '', street: '', source: '' });
    expect(result.level).toBe('poor');
    expect(result.missing).toEqual(['ko‘cha', 'onaning ish joyi', 'manba']);
  });

  it('talaba uchun fakultet ham kerak', () => {
    const student = { ...full, grade: 'Talaba', school: 'Urganch davlat universiteti' };
    expect(intakeCompleteness(student).missing).toEqual(['fakultet']);
    expect(intakeCompleteness({ ...student, faculty: 'Filologiya' }).level).toBe('complete');
  });

  it('eski yozuv (kurs o‘rniga fanlar) ham to‘liq hisoblanadi', () => {
    expect(intakeCompleteness({ ...full, courses: [], subjects: ['Fizika'] }).level).toBe('complete');
    expect(intakeCompleteness({ ...full, courses: [], subjects: [] }).missing).toEqual(['kurs']);
  });
});

describe('examSubjectsOf', () => {
  it('kurslardan imtihon fanlarini takrorsiz chiqaradi', () => {
    expect(examSubjectsOf(['IELTS', 'Beginner', 'SAT Math', 'Matematika — Milliy sertifikat'])).toEqual([
      'Ingliz tili', 'IELTS', 'Matematika',
    ]);
  });

  it('testi yo‘q kurslar fan bermaydi', () => {
    expect(examSubjectsOf(['Koreys tili', 'Kids: Ingliz tili'])).toEqual([]);
  });

  it('kurs nomlari takrorlanmaydi', () => {
    expect(new Set(COURSE_NAMES).size).toBe(COURSE_NAMES.length);
  });
});
