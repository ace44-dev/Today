import { describe, expect, it } from 'vitest';
import { buildSnapshot, countWords, isOralSection, openQuestions, entranceBreakdown, entranceLevel, waitText, normalizeShort, parseManualScores, scoreSitting, shuffleOrder, unsupportedReason, type PaperSnapshot, type SourcePaper, orderSections, examStages } from './exam-event-logic.js';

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
  it('speaking bölimini qabul qiladi (imtihonchi og‘zaki baholaydi)', () => {
    const p = paper(); p.sections[0].skill = 'speaking';
    expect(unsupportedReason(p)).toBeNull();
  });
  it('writing bölimini oçiq savol bilan qabul qiladi', () => {
    const p = paper(); p.sections[0].skill = 'writing'; p.sections[0].questions = [{ id: 30, kind: 'open', prompt: 'Essay', options: null, correctIndex: null, answer: null, points: 9 }];
    expect(unsupportedReason(p)).toBeNull();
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

describe('yozma (oçiq) javoblar', () => {
  const writing = () => {
    const p = paper();
    p.sections.push({ id: 3, skill: 'writing', title: 'W', instructions: '', passage: '', questions: [
      { id: 20, kind: 'open', prompt: 'Task 1', options: null, correctIndex: null, answer: null, points: 9 },
      { id: 21, kind: 'open', prompt: 'Task 2', options: null, correctIndex: null, answer: null, points: 9 } ] });
    return buildSnapshot(p);
  };
  it('qotirilgan varaqda oçiq savollar qoladi', () => {
    expect(writing().sections.at(-1)?.questions.map((q) => q.kind)).toEqual(['open', 'open']);
  });
  it('baholanmaguncha avtomatik ball hisoblanadi, oçiq savollar kutilmoqda', () => {
    const r = scoreSitting(writing(), { '10': 1, '11': 'toşkent', '12': 0, '20': 'essay text' });
    expect(r).toMatchObject({ score: 6, maxScore: 24, pending: 2 });
  });
  it('imtihonçi balli umumiy natijaga qöşiladi', () => {
    const r = scoreSitting(writing(), { '10': 1, '11': 'toşkent', '12': 0 }, { '20': 7, '21': 5 });
    expect(r).toMatchObject({ score: 18, maxScore: 24, pending: 0 });
    expect(r.sections.at(-1)).toMatchObject({ score: 12, max: 18 });
  });
  it('ball savol balligidan oşmaydi', () => {
    expect(scoreSitting(writing(), {}, { '20': 99, '21': 0 }).score).toBe(9);
  });
  it('parseManualScores: faqat oçiq savol, butun son, 0..ball', () => {
    const snap = writing();
    expect(parseManualScores(snap, { '20': 8, '21': 0 })).toEqual({ scores: { '20': 8, '21': 0 } });
    expect(parseManualScores(snap, { '20': 10 })).toHaveProperty('error');
    expect(parseManualScores(snap, { '20': -1 })).toHaveProperty('error');
    expect(parseManualScores(snap, { '20': 1.5 })).toHaveProperty('error');
    expect(parseManualScores(snap, { '20': '5' })).toHaveProperty('error');
    expect(parseManualScores(snap, { '10': 1 })).toHaveProperty('error');
    expect(parseManualScores(snap, null)).toHaveProperty('error');
    expect(parseManualScores(snap, [])).toHaveProperty('error');
  });
  it('countWords', () => {
    expect(countWords('  one two\nthree  ')).toBe(3);
    expect(countWords('   ')).toBe(0);
  });
});

describe('entrance result', () => {
  const snapshot = buildSnapshot({
    id: 9, kind: 'other', title: 'IELTS qabul', subject: 'IELTS', durationMin: 120,
    sections: [
      { id: 1, skill: 'listening', title: 'L', instructions: '', passage: '', audioUrl: '/uploads/a.mp3', questions: [
        { id: 1, kind: 'mcq', prompt: 'q', options: ['a', 'b'], correctIndex: 0, answer: null, points: 1 },
        { id: 2, kind: 'mcq', prompt: 'q', options: ['a', 'b'], correctIndex: 1, answer: null, points: 1 },
      ] },
      { id: 2, skill: 'writing', title: 'W', instructions: '', passage: '', questions: [
        { id: 3, kind: 'open', prompt: 'essay', options: null, correctIndex: null, answer: null, points: 8 },
      ] },
    ],
  });

  it('leaves an ungraded essay out of the percent', () => {
    const result = entranceBreakdown(snapshot, { 1: 0, 2: 0 });
    expect(result).toMatchObject({ score: 1, max: 2, percent: 50, pending: 1 });
    expect(result.skills.find((s) => s.skill === 'writing')).toMatchObject({ max: 0, pending: 1 });
  });

  it('counts the essay once the examiner has graded it', () => {
    const result = entranceBreakdown(snapshot, { 1: 0, 2: 1 }, { 3: 4 });
    expect(result).toMatchObject({ score: 6, max: 10, percent: 60, pending: 0 });
  });

  it('maps the percent to the group level', () => {
    expect([0, 34, 35, 59, 60, 79, 80, 100].map(entranceLevel)).toEqual([1, 1, 2, 2, 3, 3, 4, 4]);
  });
});

describe('waitText', () => {
  it('says the remaining wait in minutes and seconds', () => {
    expect(waitText(5 * 60_000)).toBe('5 daqiqa');
    expect(waitText(4 * 60_000 + 20_000)).toBe('4 daqiqa 20 soniya');
    expect(waitText(35_000)).toBe('35 soniya');
    expect(waitText(400)).toBe('1 soniya');
  });
});

describe('og‘zaki (Speaking) bölim', () => {
  const snapshot: PaperSnapshot = {
    paperId: 1, title: 'IELTS', kind: 'mock', subject: 'IELTS', durationMin: null,
    sections: [
      { id: 10, skill: 'reading', title: 'Reading', instructions: '', passage: 'p', questions: [{ id: 1, kind: 'mcq', prompt: 'Q', options: ['a', 'b'], correctIndex: 1, answer: null, points: 1, imageUrl: null }] },
      { id: 11, skill: 'writing', title: 'Writing', instructions: '', passage: '', questions: [{ id: 2, kind: 'open', prompt: 'Essay', options: null, correctIndex: null, answer: null, points: 9, imageUrl: null }] },
      { id: 12, skill: 'speaking', title: 'Speaking', instructions: '', passage: '', questions: [{ id: 3, kind: 'open', prompt: 'Describe your town', options: null, correctIndex: null, answer: null, points: 9, imageUrl: null }] },
    ],
  };

  it('faqat speaking bölimi og‘zaki deb belgilanadi', () => {
    expect(isOralSection({ skill: 'speaking' })).toBe(true);
    expect(isOralSection({ skill: 'writing' })).toBe(false);
    expect(openQuestions(snapshot).map((item) => [item.question.id, item.oral])).toEqual([[2, false], [3, true]]);
  });

  it('imtihonchi ball qöyguncha natija «baholanmagan» qoladi, keyin to‘liq hisoblanadi', () => {
    const before = scoreSitting(snapshot, { '1': 1 });
    expect(before.pending).toBe(2);
    expect(before.score).toBe(1);
    const after = scoreSitting(snapshot, { '1': 1 }, { '2': 6, '3': 7 });
    expect(after.pending).toBe(0);
    expect(after.score).toBe(14);
    expect(after.maxScore).toBe(19);
  });

  it('og‘zaki savolga ball qöyish mumkin, savol balligacha', () => {
    expect(parseManualScores(snapshot, { '3': 7 })).toEqual({ scores: { '3': 7 } });
    expect(parseManualScores(snapshot, { '3': 10 })).toHaveProperty('error');
  });
});

import { pickPaperId } from './exam-event-logic.js';

describe('pickPaperId', () => {
  it('varaq bo\'lmasa null', () => expect(pickPaperId([])).toBeNull());
  it('guruh topshirmagan varaqni tanlaydi', () => {
    const list = [{ id: 1, uses: 1, lastUsed: '2026-12-01' }, { id: 2, uses: 0, lastUsed: null }, { id: 3, uses: 2, lastUsed: '2026-12-10' }];
    for (const value of [0, 0.5, 0.99]) expect(pickPaperId(list, () => value)).toBe(2);
  });
  it('topshirmagan bir nechta bo\'lsa tasodifiy', () => {
    const list = [{ id: 1, uses: 0, lastUsed: null }, { id: 2, uses: 0, lastUsed: null }, { id: 3, uses: 0, lastUsed: null }];
    expect([0, 0.4, 0.9].map((value) => pickPaperId(list, () => value))).toEqual([1, 2, 3]);
  });
  it('hammasi topshirilgan: eng kam ishlatilgan, oxirgi tushganini chetlab', () => {
    const list = [{ id: 1, uses: 1, lastUsed: '2026-12-01' }, { id: 2, uses: 1, lastUsed: '2026-12-15' }, { id: 3, uses: 2, lastUsed: '2026-12-10' }];
    for (const value of [0, 0.5, 0.99]) expect(pickPaperId(list, () => value)).toBe(1);
  });
  it('bitta varaq bo\'lsa o\'shani qaytaradi', () => expect(pickPaperId([{ id: 7, uses: 3, lastUsed: '2026-12-15' }])).toBe(7));
});

describe('CEFR tartibi va bosqichlar', () => {
  it('bo\'limlarni Listening, Reading, Writing, Speaking tartibiga soladi va ichki tartibni saqlaydi', () => {
    const sections = [{ skill: 'speaking', id: 1 }, { skill: 'reading', id: 2 }, { skill: 'listening', id: 3 }, { skill: 'writing', id: 4 }, { skill: 'listening', id: 5 }, { skill: 'reading', id: 6 }];
    expect(orderSections(sections).map((section) => section.id)).toEqual([3, 5, 2, 6, 4, 1]);
  });
  it('bir ko\'nikmali varaqda bosqich yo\'q, ikkitadan ko\'p bo\'lsa vaqt CEFR ulushlariga bo\'linadi', () => {
    expect(examStages([{ skill: 'general' }, { skill: 'general' }], 60)).toEqual([]);
    expect(examStages([{ skill: 'reading' }, { skill: 'reading' }], 60)).toEqual([]);
    const stages = examStages([{ skill: 'reading' }, { skill: 'writing' }], 120);
    expect(stages).toEqual([{ skill: 'reading', limitSec: 3600 }, { skill: 'writing', limitSec: 3600 }]);
    expect(examStages([{ skill: 'listening' }, { skill: 'reading' }], null).every((stage) => stage.limitSec === null)).toBe(true);
  });
});
