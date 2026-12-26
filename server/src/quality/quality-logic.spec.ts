import { describe, expect, it } from 'vitest';
import {
  aiWeek, editableWeeks, fallbackTask, flagged, lowScores, parseAiTasks, slotOpen, updatedRows, validateAnswers, weekClosed, weekMonth, weekStart, yes2Share,
} from './quality-logic.js';

describe('weekStart', () => {
  it('haftani dushanbadan boshlaydi', () => {
    expect(weekStart('2026-12-26')).toBe('2026-12-21'); // shanba
    expect(weekStart('2026-12-21')).toBe('2026-12-21'); // dushanba
    expect(weekStart('2026-12-27')).toBe('2026-12-21'); // yakshanba
    expect(weekStart('2027-01-01')).toBe('2026-12-28');
  });
});

describe('validateAnswers', () => {
  it('hamma savolga to\'g\'ri javob bo\'lsa qabul qiladi', () => {
    expect(validateAnswers([1, 2], { 1: 'no', 2: 'yes2' })).toEqual({ 1: 'no', 2: 'yes2' });
  });
  it('javobsiz, begona yoki noto\'g\'ri qiymatni rad etadi', () => {
    expect(() => validateAnswers([1, 2], { 1: 'no' })).toThrow();
    expect(() => validateAnswers([1], { 1: 'no', 9: 'yes' })).toThrow();
    expect(() => validateAnswers([1], { 1: 'maybe' })).toThrow();
    expect(() => validateAnswers([1], null)).toThrow();
  });
});

describe('yes2Share va flagged', () => {
  const rows = [{ no: 3, yes: 1, yes2: 1 }, { no: 0, yes: 0, yes2: 2 }];
  it('"Ha 2+" ulushini foizda hisoblaydi', () => expect(yes2Share(rows)).toBe(43));
  it('bo\'sh bo\'lsa 0', () => expect(yes2Share([])).toBe(0));
  it('kamida 5 javob va chegaradan yuqori bo\'lsa belgilaydi', () => {
    expect(flagged({ responses: 5, yes2Pct: 20, thresholdPct: 20 })).toBe(true);
    expect(flagged({ responses: 4, yes2Pct: 90, thresholdPct: 20 })).toBe(false);
    expect(flagged({ responses: 10, yes2Pct: 19, thresholdPct: 20 })).toBe(false);
  });
});

describe('slotOpen', () => {
  const s = { weekdays: [1, 3], startHour: 14, endHour: 17 };
  it('ish kuni va soat oralig\'ida ochiq', () => {
    expect(slotOpen(s, '2026-12-28', 14)).toBe(true); // dushanba
    expect(slotOpen(s, '2026-12-30', 16)).toBe(true); // chorshanba
  });
  it('boshqa kun, oraliqdan tashqari yoki tugash soati yopiq', () => {
    expect(slotOpen(s, '2026-12-29', 15)).toBe(false); // seshanba
    expect(slotOpen(s, '2026-12-28', 17)).toBe(false);
    expect(slotOpen(s, '2026-12-28', 13)).toBe(false);
  });
});

describe('lowScores va fallbackTask', () => {
  it('2 va undan pastni oladi', () => {
    expect(lowScores({ behaviour: 2, homework: 5, understanding: 1, memorization: null })).toEqual(['behaviour', 'understanding']);
    expect(lowScores({ behaviour: 3, homework: 3, understanding: 3, memorization: 3 })).toEqual([]);
  });
  it('qoida bo\'yicha topshiriq matni', () => {
    const t = fallbackTask('Ali Valiyev', ['homework', 'memorization']);
    expect(t.title).toContain('Ali Valiyev');
    expect(t.description).toContain('uy vazifasi');
    expect(t.description).toContain('yodlaş');
  });
});

describe('parseAiTasks', () => {
  it('JSON ichidagi topshiriqlarni oladi va faqat ruxsat etilgan o\'quvchilarni qoldiradi', () => {
    const text = '```json\n{"tasks":[{"studentId":5,"title":"Uy vazifasi","description":"Har kuni tekshiring"},{"studentId":9,"title":"x","description":"y"}]}\n```';
    expect(parseAiTasks(text, [5, 6])).toEqual([{ studentId: 5, title: 'Uy vazifasi', description: 'Har kuni tekshiring' }]);
  });
  it('yaroqsiz javobda null', () => {
    expect(parseAiTasks('salom', [5])).toBeNull();
    expect(parseAiTasks('{"tasks":"x"}', [5])).toBeNull();
  });
  it('uzun matnni kesadi va 10 tadan oshirmaydi', () => {
    const many = { tasks: Array.from({ length: 15 }, () => ({ studentId: 5, title: 'a'.repeat(300), description: 'b'.repeat(3000) })) };
    const r = parseAiTasks(JSON.stringify(many), [5])!;
    expect(r).toHaveLength(10);
    expect(r[0].title.length).toBeLessThanOrEqual(150);
    expect(r[0].description.length).toBeLessThanOrEqual(1000);
  });
});

describe('updatedRows', () => {
  it('UPDATE natijasidan qatorlarni oladi', () => {
    expect(updatedRows([[], 0])).toEqual([]);
    expect(updatedRows([[{ id: 1 }], 1])).toEqual([{ id: 1 }]);
    expect(updatedRows([{ id: 2 }])).toEqual([{ id: 2 }]);
  });
});

describe('hafta muddatlari (imtiyoz: keyingi seshanbagacha)', () => {
  it('dushanba va seshanba o\'tgan hafta ham ochiq', () => {
    expect(editableWeeks('2026-12-28')).toEqual(['2026-12-28', '2026-12-21']); // dushanba
    expect(editableWeeks('2026-12-29')).toEqual(['2026-12-28', '2026-12-21']); // seshanba
    expect(editableWeeks('2026-12-30')).toEqual(['2026-12-28']); // chorshanba
  });
  it('hafta chorshanbadan yopiladi (jarima va AI shundan keyin)', () => {
    expect(weekClosed('2026-12-21', '2026-12-29')).toBe(false);
    expect(weekClosed('2026-12-21', '2026-12-30')).toBe(true);
    expect(aiWeek('2026-12-29')).toBeNull();
    expect(aiWeek('2026-12-30')).toBe('2026-12-21');
  });
  it('hafta tugagan oyga tegishli', () => {
    expect(weekMonth('2026-12-28')).toBe('2027-01'); // 28.12–03.01
    expect(weekMonth('2026-12-21')).toBe('2026-12');
  });
});
