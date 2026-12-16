import { describe, expect, it } from 'vitest';
import { normalizeQuestion, safeAudioUrl } from './exam-papers.service.js';

const mcq = (patch: Record<string, unknown> = {}) => ({ kind: 'mcq', prompt: 'Savol matni?', options: ['a', 'b', 'c'], correctIndex: 1, ...patch });
const message = (fn: () => unknown) => { try { fn(); return ''; } catch (cause) { return String((cause as { message?: string }).message); } };

describe('safeAudioUrl', () => {
  it('faqat özimiz yuklagan audio yölini qabul qiladi', () => {
    for (const ok of ['/uploads/a1-b2.mp3', '/uploads/a.m4a', '/uploads/a.ogg', '/uploads/a.wav']) expect(safeAudioUrl(ok)).toBe(ok);
  });
  it('yöl ötiş, taşqi manzil va boşqa fayl turini rad etadi', () => {
    for (const bad of ['/uploads/../../secret', '/uploads/a/b.mp3', 'https://x.example/a.mp3', '/uploads/a.png', '/uploads/a', '', null, undefined, 5]) expect(safeAudioUrl(bad)).toBeNull();
  });
});

describe('normalizeQuestion: töğri javob', () => {
  it('belgilanmagan (null, undefined, böş) töğri javob rad etiladi: jimgina "A" bölib qolmaydi', () => {
    for (const correctIndex of [null, undefined, '']) expect(message(() => normalizeQuestion(mcq({ correctIndex }), 'x'))).toMatch(/töğri javobni belgilang/);
  });
  it('0 (A varianti) töğri javob sifatida qabul qilinadi', () => {
    expect(normalizeQuestion(mcq({ correctIndex: 0 }), 'x').correctIndex).toBe(0);
  });
  it('çegaradan taşqari indeks rad etiladi', () => {
    expect(message(() => normalizeQuestion(mcq({ correctIndex: 3 }), 'x'))).toMatch(/belgilang/);
  });
});

describe('normalizeQuestion: uzun matn', () => {
  it('qölda yozilganda jimgina qirqilmaydi, aniq xato beradi', () => {
    expect(message(() => normalizeQuestion(mcq({ prompt: 'q'.repeat(2001) }), '1-savol'))).toMatch(/2000 belgidan oşmasligi kerak \(hozir 2001 ta\)/);
    expect(message(() => normalizeQuestion(mcq({ options: ['a', 'b'.repeat(401)] }), '1-savol'))).toMatch(/400 belgidan/);
    expect(message(() => normalizeQuestion({ kind: 'short', prompt: 'savol?', answer: 'x'.repeat(401) }, '1-savol'))).toMatch(/400 belgidan/);
  });
  it('çegaradagi matn ötadi', () => {
    expect(normalizeQuestion(mcq({ prompt: 'q'.repeat(2000) }), 'x').prompt).toHaveLength(2000);
  });
  it('PDF import (yumşoq rejim) uzun matnni qirqadi va importni töxtatmaydi', () => {
    expect(normalizeQuestion(mcq({ prompt: 'q'.repeat(2500) }), 'x', true).prompt).toHaveLength(2000);
  });
});

describe('normalizeQuestion: qoralama (yarim yozilgan savol)', () => {
  it('matn, variant va töğri javob böş bölsa ham saqlanadi', () => {
    const q = normalizeQuestion({ kind: 'mcq', prompt: '', options: ['', '', '', ''], correctIndex: null, points: 1 }, 'x', false, true);
    expect(q.prompt).toBe('');
    expect(q.options).toEqual(['', '', '', '']);
    expect(q.correctIndex).toBeNull();
  });
  it('qisqa javob böş bölsa ham saqlanadi', () => {
    expect(normalizeQuestion({ kind: 'short', prompt: '', answer: '' }, 'x', false, true).answer).toBe('');
  });
  it('baribir tekshiriladi: ball, javob soni, uzunlik, tur', () => {
    expect(message(() => normalizeQuestion(mcq({ points: 0 }), 'x', false, true))).toMatch(/ball/);
    expect(message(() => normalizeQuestion(mcq({ options: ['a', 'b', 'c', 'd', 'e', 'f', 'g'] }), 'x', false, true))).toMatch(/variant/);
    expect(message(() => normalizeQuestion(mcq({ prompt: 'q'.repeat(2001) }), 'x', false, true))).toMatch(/2000 belgidan/);
    expect(message(() => normalizeQuestion({ kind: 'zzz', prompt: 'savol' }, 'x', false, true))).toMatch(/tur/);
  });
  it('töğri belgilangan javob qoralamada ham saqlanadi', () => {
    expect(normalizeQuestion(mcq({ correctIndex: 2 }), 'x', false, true).correctIndex).toBe(2);
  });
  it('naşr qoidasi (draft=false) özgarmagan: töliq bölmagan savol rad etiladi', () => {
    expect(message(() => normalizeQuestion({ kind: 'mcq', prompt: '', options: ['', '', '', ''], correctIndex: null }, '2-bölim, 3-savol'))).toMatch(/2-bölim, 3-savol: savol matni kerak/);
  });
});
