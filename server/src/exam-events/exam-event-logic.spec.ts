import { describe, expect, it } from 'vitest';
import { buildSnapshot, normalizeShort, scoreSitting, shuffleOrder, unsupportedReason, type SourcePaper } from './exam-event-logic.js';

const paper = (over: Partial<SourcePaper> = {}): SourcePaper => ({
  id: 7, kind: 'midterm', title: 'Oraliq', subject: 'Matematika', durationMin: 45,
  sections: [
    { id: 1, skill: 'general', title: 'A', instructions: '', passage: '', questions: [
      { id: 10, kind: 'mcq', prompt: '2+2?', options: ['3', '4'], correctIndex: 1, answer: null, points: 2 },
      { id: 11, kind: 'short', prompt: 'Poytaxt?', options: null, correctIndex: null, answer: ' Toşkent ', points: 3 },
    ] },
    { id: 2, skill: 'reading', title: 'R', instructions: '', passage: 'matn', questions: [
      { id: 12, kind: 'mcq', prompt: 'Q', options: ['a', 'b', 'c'], correctIndex: 0, answer: null, points: 1 },
    ] },
  ],
  ...over,
});

describe('unsupportedReason', () => {
  it('general va reading bölimlarni qabul qiladi', () => expect(unsupportedReason(paper())).toBeNull());
  it.each(['writing', 'speaking'])('%s bölimini rad etadi', (skill) => {
    const p = paper(); p.sections[0].skill = skill;
    expect(unsupportedReason(p)).toMatch(/qöllab-quvvatlanmaydi/);
  });
  it('listeningni audio bilan qabul qiladi, audiosizni rad etadi', () => {
    const p = paper(); p.sections[1].skill = 'listening'; p.sections[1].audioUrl = '/uploads/a-1.mp3';
    expect(unsupportedReason(p)).toBeNull();
    p.sections[1].audioUrl = null;
    expect(unsupportedReason(p)).toMatch(/audio yuklanmagan/);
  });
  it('qotirilgan varaqda faqat listening audiosi qoladi', () => {
    const p = paper(); p.sections[0].audioUrl = '/uploads/x.mp3'; p.sections[1].skill = 'listening'; p.sections[1].audioUrl = '/uploads/a-1.mp3';
    const snap = buildSnapshot(p);
    expect(snap.sections.map((s) => s.audioUrl)).toEqual([null, '/uploads/a-1.mp3']);
  });
  it('oçiq savolni rad etadi', () => {
    const p = paper(); p.sections[0].questions[0].kind = 'open';
    expect(unsupportedReason(p)).toMatch(/qöllab-quvvatlanmaydi/);
  });
  it('savolsiz varaqni rad etadi', () => expect(unsupportedReason(paper({ sections: [] }))).toMatch(/savol yöq/));
});

describe('scoreSitting', () => {
  const snap = buildSnapshot(paper());
  it('hammasi töğri bölsa töliq ball (böş joy va harf farqisiz)', () => {
    const r = scoreSitting(snap, { '10': 1, '11': 'toşkent', '12': 0 });
    expect(r).toMatchObject({ score: 6, maxScore: 6 });
    expect(r.sections).toEqual([{ sectionId: 1, score: 5, max: 5 }, { sectionId: 2, score: 1, max: 1 }]);
  });
  it('notöğri va böş javob 0 ball', () => {
    expect(scoreSitting(snap, { '10': 0, '11': '' }).score).toBe(0);
    expect(scoreSitting(snap, {}).score).toBe(0);
  });
  it('turi mos kelmagan javob hisoblanmaydi', () => {
    expect(scoreSitting(snap, { '10': 'x', '11': 4 }).score).toBe(0);
  });
});

describe('snapshot va aralaştiriş', () => {
  it('oçiq bölmagan savollarni saqlaydi, böş bölimni taşlaydi', () => {
    const p = paper(); p.sections.push({ id: 3, skill: 'general', title: '', instructions: '', passage: '', questions: [] });
    expect(buildSnapshot(p).sections.map((s) => s.id)).toEqual([1, 2]);
  });
  it('shuffleOrder bir xil seed bilan bir xil, elementlar saqlanadi', () => {
    const ids = [1, 2, 3, 4, 5, 6, 7, 8];
    expect(shuffleOrder(ids, 42)).toEqual(shuffleOrder(ids, 42));
    expect([...shuffleOrder(ids, 42)].sort((a, b) => a - b)).toEqual(ids);
    expect(ids).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });
  it('normalizeShort eski va yangi alifboni tenglashtiradi', () => {
    expect(normalizeShort('Toshkent')).toBe(normalizeShort('Toşkent'));
    expect(normalizeShort("O'zbek")).toBe(normalizeShort('Özbek'));
    expect(normalizeShort('Bog‘ot')).toBe(normalizeShort('Boğot'));
  });
  it('normalizeShort ortiqça böş joylarni birlaştiradi', () => expect(normalizeShort('  New   York ')).toBe('new york'));
});
