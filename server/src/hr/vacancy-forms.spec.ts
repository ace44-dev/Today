import { describe, expect, it } from 'vitest';
import { normalizeUzPhone } from './hr-application-logic.js';
import { parseVacancyAnswers, VACANCY_FORMS, VACANCY_POSITIONS } from './vacancy-forms.js';

const ctx = { filialIds: [1, 2], filialName: (id: number) => (id === 1 ? 'Urganch' : 'Shovot'), subjects: ['Matematika', 'Ingliz tili'], normalizePhone: normalizeUzPhone, year: 2026 };

/** Hamma savolga to'g'ri javob. */
function fullAnswers(form: 'teacher' | 'manager'): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const s of VACANCY_FORMS[form]) for (const q of s.questions) {
    out[q.key] = q.type === 'year' ? '1998' : q.type === 'phone' ? '90 123 45 67' : q.type === 'yesno' ? 'Ha'
      : q.type === 'choice' ? q.options![0] : q.type === 'subjects' ? ['Matematika'] : q.type === 'filial' ? 2 : q.key === 'fullName' ? 'Karimova Hulkar' : 'Javob';
  }
  return out;
}

describe('vacancy forms', () => {
  it('teacher and support use the teacher form, the rest the manager form', () => {
    expect(VACANCY_POSITIONS.filter((p) => p.form === 'teacher').map((p) => p.key)).toEqual(['teacher', 'support']);
    expect(VACANCY_FORMS.teacher.flatMap((s) => s.questions)).toHaveLength(28);
    // Menejer anketasidagi 27 savol + filial tanlovi (ariza filialga tushishi uchun).
    expect(VACANCY_FORMS.manager.flatMap((s) => s.questions)).toHaveLength(28);
  });

  it('parses a full teacher answer set into application fields', () => {
    const r = parseVacancyAnswers({ position: 'teacher', answers: { ...fullAnswers('teacher'), subjects: ['Matematika', 'Ingliz tili', 'Fake'], subjectsOther: 'Fizika' } }, ctx);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value).toMatchObject({ position: 'Ustoz (öqituvçi)', form: 'teacher', fullName: 'Karimova Hulkar', phone: '+998901234567', filialId: 2, education: 'Javob', experience: 'Javob' });
    expect(r.value.answers.find((a) => a.label.startsWith('Qaysi fan'))?.value).toBe('Matematika, Ingliz tili, Fizika');
    expect(r.value.answers.find((a) => a.label.startsWith('Qaysi filialda'))?.value).toBe('Shovot');
    expect(r.value.answers).toHaveLength(28);
  });

  it('rejects missing or invalid answers with a readable message', () => {
    const base = fullAnswers('manager');
    expect(parseVacancyAnswers({ position: 'boss', answers: base }, ctx)).toEqual({ ok: false, error: 'Lavozimni tanlang' });
    expect(parseVacancyAnswers({ position: 'manager', answers: { ...base, birthYear: '2020' } }, ctx).ok).toBe(false);
    expect(parseVacancyAnswers({ position: 'manager', answers: { ...base, phone: '123' } }, ctx).ok).toBe(false);
    expect(parseVacancyAnswers({ position: 'manager', answers: { ...base, hours: 'balki' } }, ctx).ok).toBe(false);
    expect(parseVacancyAnswers({ position: 'manager', answers: { ...base, filial: 99 } }, ctx).ok).toBe(false);
    const empty = parseVacancyAnswers({ position: 'manager', answers: { ...base, conflict: '   ' } }, ctx);
    expect(empty.ok === false && empty.error.startsWith('Javob bering')).toBe(true);
  });

  it('uses the QR-locked filial instead of the answer', () => {
    const r = parseVacancyAnswers({ position: 'sales', answers: { ...fullAnswers('manager'), filial: undefined } }, { ...ctx, lockedFilialId: 1 });
    expect(r.ok && r.value.filialId).toBe(1);
  });
});
