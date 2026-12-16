import { describe, expect, it } from 'vitest';
import { intakeCompleteness, type IntakeCompletenessInput } from './completeness.js';
import { COURSE_NAMES, examSubjectsOf } from './courses.js';

const full: IntakeCompletenessInput = {
  fullName: 'Ali Valiyev', phone1: '+998 90 123 45 67', birthDate: '2010-01-01', grade: '9-sinf',
  district: 'Urganç şahri', mahalla: 'Boğişamol', street: 'Navoiy', houseNo: '12', school: '12-maktab',
  fatherName: 'Anvar', fatherJob: 'Haydovçi', fatherPhone: '+998 90 111 11 11',
  motherName: 'Dilnoza', motherJob: 'Şifokor', motherPhone: '+998 90 222 22 22',
  medium: "Özbek", source: 'Telegram', courses: ['IELTS'],
};

describe('intakeCompleteness', () => {
  it('töliq anketa — complete', () => {
    const result = intakeCompleteness(full);
    expect(result).toMatchObject({ missing: [], level: 'complete', filled: result.total });
  });

  it('1-2 ta yetişmasa — partial', () => {
    expect(intakeCompleteness({ ...full, motherJob: '' }).level).toBe('partial');
    expect(intakeCompleteness({ ...full, motherJob: '', street: ' ' }).level).toBe('partial');
  });

  it('3 va undan köp yetişmasa — poor', () => {
    const result = intakeCompleteness({ ...full, motherJob: '', street: '', source: '' });
    expect(result.level).toBe('poor');
    expect(result.missing).toEqual(['köça', 'onaning iş joyi', 'manba']);
  });

  it('talaba uçun fakultet ham kerak', () => {
    const student = { ...full, grade: 'Talaba', school: 'Urganç davlat universiteti' };
    expect(intakeCompleteness(student).missing).toEqual(['fakultet']);
    expect(intakeCompleteness({ ...student, faculty: 'Filologiya' }).level).toBe('complete');
  });

  it('eski yozuv (kurs örniga fanlar) ham töliq hisoblanadi', () => {
    expect(intakeCompleteness({ ...full, courses: [], subjects: ['Fizika'] }).level).toBe('complete');
    expect(intakeCompleteness({ ...full, courses: [], subjects: [] }).missing).toEqual(['kurs']);
  });
});

describe('examSubjectsOf', () => {
  it('kurslardan imtihon fanlarini takrorsiz çiqaradi', () => {
    expect(examSubjectsOf(['IELTS', 'Beginner', 'SAT Math', 'Matematika — Milliy sertifikat'])).toEqual([
      'Ingliz tili', 'IELTS', 'Matematika',
    ]);
  });

  it('testi yöq kurslar fan bermaydi', () => {
    expect(examSubjectsOf(['Koreys tili', 'Kids: Ingliz tili'])).toEqual([]);
  });

  it('kurs nomlari takrorlanmaydi', () => {
    expect(new Set(COURSE_NAMES).size).toBe(COURSE_NAMES.length);
  });
});
