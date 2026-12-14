import { describe, expect, it } from 'vitest';
import { buildSnapshot } from '../exam-events/exam-event-logic.js';
import { safeImageUrl } from './exam-papers.service.js';

describe('safeImageUrl', () => {
  it('faqat o‘zimiz yuklagan rasmni qabul qiladi', () => {
    expect(safeImageUrl('/uploads/abc-123def.png')).toBe('/uploads/abc-123def.png');
    expect(safeImageUrl('/uploads/x1.jpg')).toBe('/uploads/x1.jpg');
    expect(safeImageUrl('/uploads/x1.webp')).toBe('/uploads/x1.webp');
  });

  it('tashqi manzil, data:, yo‘l o‘tish va boshqa fayl turini rad etadi', () => {
    for (const bad of ['https://evil.example/a.png', 'data:image/png;base64,AAAA', '/uploads/../secret.png', '/uploads/a/b.png', '/uploads/a.svg', '/uploads/a.mp3', '', null, undefined, 42]) {
      expect(safeImageUrl(bad)).toBeNull();
    }
  });
});

describe('buildSnapshot: savol rasmi', () => {
  it('rasm yo‘li qotirilgan varaqqa o‘tadi, rasmsiz savolda null bo‘ladi', () => {
    const snapshot = buildSnapshot({
      id: 1, kind: 'midterm', title: 'T', subject: 'Matematika', durationMin: 30,
      sections: [{ id: 1, skill: 'general', title: '', instructions: '', passage: '', questions: [
        { id: 10, kind: 'mcq', prompt: 'Grafikka qarang', options: ['a', 'b'], correctIndex: 0, answer: null, points: 1, imageUrl: '/uploads/g1.png' },
        { id: 11, kind: 'short', prompt: '$x^2=4$', options: null, correctIndex: null, answer: '2', points: 1 },
      ] }],
    });
    expect(snapshot.sections[0].questions.map((q) => q.imageUrl)).toEqual(['/uploads/g1.png', null]);
  });
});
