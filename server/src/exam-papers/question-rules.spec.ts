import { describe, expect, it } from 'vitest';
import { normalizeQuestion, safeAudioUrl } from './exam-papers.service.js';

const mcq = (patch: Record<string, unknown> = {}) => ({ kind: 'mcq', prompt: 'Savol matni?', options: ['a', 'b', 'c'], correctIndex: 1, ...patch });
const message = (fn: () => unknown) => { try { fn(); return ''; } catch (cause) { return String((cause as { message?: string }).message); } };

describe('safeAudioUrl', () => {
  it('faqat o‘zimiz yuklagan audio yo‘lini qabul qiladi', () => {
    for (const ok of ['/uploads/a1-b2.mp3', '/uploads/a.m4a', '/uploads/a.ogg', '/uploads/a.wav']) expect(safeAudioUrl(ok)).toBe(ok);
  });
  it('yo‘l o‘tish, tashqi manzil va boshqa fayl turini rad etadi', () => {
    for (const bad of ['/uploads/../../secret', '/uploads/a/b.mp3', 'https://x.example/a.mp3', '/uploads/a.png', '/uploads/a', '', null, undefined, 5]) expect(safeAudioUrl(bad)).toBeNull();
  });
});

describe('normalizeQuestion: to‘g‘ri javob', () => {
  it('belgilanmagan (null, undefined, bo‘sh) to‘g‘ri javob rad etiladi: jimgina "A" bo‘lib qolmaydi', () => {
    for (const correctIndex of [null, undefined, '']) expect(message(() => normalizeQuestion(mcq({ correctIndex }), 'x'))).toMatch(/to‘g‘ri javobni belgilang/);
  });
  it('0 (A varianti) to‘g‘ri javob sifatida qabul qilinadi', () => {
    expect(normalizeQuestion(mcq({ correctIndex: 0 }), 'x').correctIndex).toBe(0);
  });
  it('chegaradan tashqari indeks rad etiladi', () => {
    expect(message(() => normalizeQuestion(mcq({ correctIndex: 3 }), 'x'))).toMatch(/belgilang/);
  });
});

describe('normalizeQuestion: uzun matn', () => {
  it('qo‘lda yozilganda jimgina qirqilmaydi, aniq xato beradi', () => {
    expect(message(() => normalizeQuestion(mcq({ prompt: 'q'.repeat(2001) }), '1-savol'))).toMatch(/2000 belgidan oshmasligi kerak \(hozir 2001 ta\)/);
    expect(message(() => normalizeQuestion(mcq({ options: ['a', 'b'.repeat(401)] }), '1-savol'))).toMatch(/400 belgidan/);
    expect(message(() => normalizeQuestion({ kind: 'short', prompt: 'savol?', answer: 'x'.repeat(401) }, '1-savol'))).toMatch(/400 belgidan/);
  });
  it('chegaradagi matn o‘tadi', () => {
    expect(normalizeQuestion(mcq({ prompt: 'q'.repeat(2000) }), 'x').prompt).toHaveLength(2000);
  });
  it('PDF import (yumshoq rejim) uzun matnni qirqadi va importni to‘xtatmaydi', () => {
    expect(normalizeQuestion(mcq({ prompt: 'q'.repeat(2500) }), 'x', true).prompt).toHaveLength(2000);
  });
});

describe('normalizeQuestion: qoralama (yarim yozilgan savol)', () => {
  it('matn, variant va to‘g‘ri javob bo‘sh bo‘lsa ham saqlanadi', () => {
    const q = normalizeQuestion({ kind: 'mcq', prompt: '', options: ['', '', '', ''], correctIndex: null, points: 1 }, 'x', false, true);
    expect(q.prompt).toBe('');
    expect(q.options).toEqual(['', '', '', '']);
    expect(q.correctIndex).toBeNull();
  });
  it('qisqa javob bo‘sh bo‘lsa ham saqlanadi', () => {
    expect(normalizeQuestion({ kind: 'short', prompt: '', answer: '' }, 'x', false, true).answer).toBe('');
  });
  it('baribir tekshiriladi: ball, javob soni, uzunlik, tur', () => {
    expect(message(() => normalizeQuestion(mcq({ points: 0 }), 'x', false, true))).toMatch(/ball/);
    expect(message(() => normalizeQuestion(mcq({ options: ['a', 'b', 'c', 'd', 'e', 'f', 'g'] }), 'x', false, true))).toMatch(/variant/);
    expect(message(() => normalizeQuestion(mcq({ prompt: 'q'.repeat(2001) }), 'x', false, true))).toMatch(/2000 belgidan/);
    expect(message(() => normalizeQuestion({ kind: 'zzz', prompt: 'savol' }, 'x', false, true))).toMatch(/tur/);
  });
  it('to‘g‘ri belgilangan javob qoralamada ham saqlanadi', () => {
    expect(normalizeQuestion(mcq({ correctIndex: 2 }), 'x', false, true).correctIndex).toBe(2);
  });
  it('nashr qoidasi (draft=false) o‘zgarmagan: to‘liq bo‘lmagan savol rad etiladi', () => {
    expect(message(() => normalizeQuestion({ kind: 'mcq', prompt: '', options: ['', '', '', ''], correctIndex: null }, '2-bo‘lim, 3-savol'))).toMatch(/2-bo‘lim, 3-savol: savol matni kerak/);
  });
});
