import { describe, expect, it } from 'vitest';
import { computePayroll, leaveDays, leaveKindOn, monthDates } from './hr-payroll-logic.js';

const WEEK = [1, 2, 3, 4, 5]; // dushanba-juma
const base = { month: '2026-11', today: '2026-12-01', base: 2_100_000, workDays: WEEK, since: null, lateMinutes: 0, leaves: [], probationDeduction: 0, adjustments: [] };

describe('hr-payroll-logic', () => {
  it('monthDates oydagi kunlar sonini beradi', () => {
    expect(monthDates('2026-02')).toHaveLength(28);
    expect(monthDates('2026-11')).toHaveLength(30);
  });
  it('hamma kun kelgan bo\'lsa to\'liq oylik', () => {
    const present = monthDates('2026-11').filter((d) => WEEK.includes(((new Date(`${d}T00:00:00Z`).getUTCDay() + 6) % 7) + 1));
    const r = computePayroll({ ...base, presentDates: present });
    expect(r.planned).toBe(21);
    expect(r.absent).toBe(0);
    expect(r.net).toBe(2_100_000);
  });
  it('kelmagan kun kunlik stavka bo\'yicha ushlanadi', () => {
    const r = computePayroll({ ...base, presentDates: [] });
    expect(r.absent).toBe(21);
    expect(r.dayRate).toBe(100_000);
    expect(r.net).toBe(0);
    const some = computePayroll({ ...base, presentDates: monthDates('2026-11').slice(0, 21) });
    expect(some.absent).toBeGreaterThan(0);
    expect(some.net).toBe(2_100_000 - some.absent * 100_000);
  });
  it('haq to\'lanadigan ta\'til ushlanmaydi, haq to\'lanmaydigani ushlanadi', () => {
    const paid = computePayroll({ ...base, presentDates: [], leaves: [{ from: '2026-11-02', to: '2026-11-06', kind: 'vacation' }] });
    expect(paid.paidLeave).toBe(5);
    expect(paid.absent).toBe(16);
    const unpaid = computePayroll({ ...base, presentDates: [], leaves: [{ from: '2026-11-02', to: '2026-11-06', kind: 'unpaid' }] });
    expect(unpaid.unpaidLeave).toBe(5);
    expect(unpaid.unpaidDeduction).toBe(500_000);
  });
  it('hali o\'tmagan kunlar kelmagan sanalmaydi', () => {
    const r = computePayroll({ ...base, month: '2026-12', today: '2026-12-10', presentDates: [] });
    expect(r.absent).toBe(7); // 1..9-dekabr ish kunlari
  });
  it('ishga kirishdan oldingi kunlar hisoblanmaydi', () => {
    const r = computePayroll({ ...base, since: '2026-11-16', presentDates: [] });
    expect(r.planned).toBe(11);
  });
  it('sinov avansi ushlanadi, yetmasa shortfall', () => {
    const present = monthDates('2026-11');
    const r = computePayroll({ ...base, presentDates: present, probationDeduction: 350_000 });
    expect(r.net).toBe(1_750_000);
    const small = computePayroll({ ...base, base: 100_000, presentDates: present, probationDeduction: 350_000 });
    expect(small.net).toBe(0);
    expect(small.shortfall).toBe(250_000);
  });
  it('mukofot va jarima net ga ta\'sir qiladi', () => {
    const r = computePayroll({ ...base, presentDates: monthDates('2026-11'), adjustments: [{ kind: 'bonus', amount: 200_000 }, { kind: 'deduction', amount: 50_000 }] });
    expect(r.adjustmentsTotal).toBe(150_000);
    expect(r.net).toBe(2_250_000);
  });
  it('leaveKindOn va leaveDays', () => {
    expect(leaveKindOn('2026-11-05', [{ from: '2026-11-01', to: '2026-11-10', kind: 'sick' }])).toBe('sick');
    expect(leaveKindOn('2026-11-11', [{ from: '2026-11-01', to: '2026-11-10', kind: 'sick' }])).toBeNull();
    expect(leaveDays('2026-11-01', '2026-11-03')).toBe(3);
  });
});

describe('kech qolish jarimasi', () => {
  const present = monthDates('2026-11');
  it('bepul daqiqalardan oshgani jarimalanadi', () => {
    const r = computePayroll({ ...base, presentDays: undefined, presentDates: present, lateMinutes: 75, latePenaltyPerMin: 1_000, lateFreeMin: 15 } as never);
    expect(r.lateDeduction).toBe(60_000);
    expect(r.net).toBe(2_100_000 - 60_000);
  });
  it('sozlama bo\'lmasa jarima yo\'q', () => {
    expect(computePayroll({ ...base, presentDates: present, lateMinutes: 500 }).lateDeduction).toBe(0);
  });
  it('bepul limit ichida jarima yo\'q', () => {
    expect(computePayroll({ ...base, presentDates: present, lateMinutes: 30, latePenaltyPerMin: 1_000, lateFreeMin: 30 }).lateDeduction).toBe(0);
    // Katta pog'ona: 70 daqiqalik kun bitta katta jarima, 20 daqiqalik kun daqiqasiga.
    expect(computePayroll({ ...base, presentDates: present, lateMinutes: 90, lateDayMinutes: [70, 20], latePenaltyPerMin: 1_000,
      lateBigAfterMin: 60, lateBigPenalty: 50_000 }).lateDeduction).toBe(70_000);
    expect(computePayroll({ ...base, presentDates: present, lateMinutes: 90, lateDayMinutes: [70, 20], latePenaltyPerMin: 1_000 }).lateDeduction).toBe(90_000);
  });
  it('jarima oylikdan oshib ketmaydi', () => {
    const r = computePayroll({ ...base, presentDates: present, lateMinutes: 100_000, latePenaltyPerMin: 1_000 });
    expect(r.lateDeduction).toBe(2_100_000);
    expect(r.net).toBe(0);
  });

  describe('jarimalar', () => {
    const allDays = monthDates('2026-11').filter((d) => WEEK.includes(((new Date(`${d}T00:00:00Z`).getUTCDay() + 6) % 7) + 1));
    it('oyiga 3 kundan oshgan ta\'til kunlari uchun jarima (kasallik hisobga olinmaydi)', () => {
      const leaves = [{ from: '2026-11-02', to: '2026-11-06', kind: 'vacation' as const }, { from: '2026-11-09', to: '2026-11-10', kind: 'sick' as const }];
      const present = allDays.filter((d) => !(d >= '2026-11-02' && d <= '2026-11-10'));
      const r = computePayroll({ ...base, presentDates: present, leaves, leaveFreeDays: 3, leavePenaltyPerDay: 50_000 });
      expect(r.leaveExtraDays).toBe(2);
      expect(r.leaveFine).toBe(100_000);
      expect(r.net).toBe(2_000_000);
    });
    it('cheklov belgilanmagan bo\'lsa ta\'til jarimasi yo\'q', () => {
      const leaves = [{ from: '2026-11-02', to: '2026-11-13', kind: 'vacation' as const }];
      expect(computePayroll({ ...base, presentDates: allDays, leaves, leaveFreeDays: null, leavePenaltyPerDay: 50_000 }).leaveFine).toBe(0);
    });
    it('past imtihon va har kechikish uchun qat\'iy jarima', () => {
      const r = computePayroll({ ...base, presentDates: allDays, examFails: 2, examPenalty: 30_000, lateTimes: 3, latePenaltyPerTime: 10_000 });
      expect(r.examFine).toBe(60_000);
      expect(r.lateDeduction).toBe(30_000);
      expect(r.net).toBe(2_100_000 - 90_000);
    });
    it('ruxsatsiz kelmagan kun uchun jarima, bekor qilingani hisobga olinmaydi', () => {
      const present = allDays.slice(2);
      const r = computePayroll({ ...base, presentDates: present, absentPenaltyPerDay: 40_000, examFails: 1, examPenalty: 30_000 });
      expect(r.absent).toBe(2);
      expect(r.absentFine).toBe(80_000);
      const w = computePayroll({ ...base, presentDates: present, absentPenaltyPerDay: 40_000, examFails: 1, examPenalty: 30_000, waived: ['absent'] });
      expect(w.absentFine).toBe(0);
      expect(w.fines.absent).toBe(80_000);
      expect(r.net - w.net).toBe(-80_000);
    });
  });
});

describe('erta ketish, tanaffus, ruxsat va davomat KPI', () => {
  const present = monthDates('2026-11');
  it('har jarima alohida hisoblanadi va oylikdan ayriladi', () => {
    const r = computePayroll({ ...base, presentDates: present, lateMinutes: 0,
      earlyMinutes: 30, earlyPenaltyPerMin: 1_000, breakLateMinutes: 10, breakPenaltyPerMin: 500,
      noCheckoutDays: 2, noCheckoutPenalty: 20_000, permitMinutes: 60, permitPenaltyPerMin: 100 });
    expect([r.earlyFine, r.breakFine, r.noCheckoutFine, r.permitFine]).toEqual([30_000, 5_000, 40_000, 6_000]);
    expect(r.net).toBe(2_100_000 - 81_000);
  });
  it('davomat KPI: eng yuqori yetgan pog\'ona qo\'shiladi', () => {
    const tiers = [{ percent: 90, amount: 100_000 }, { percent: 100, amount: 300_000 }, { percent: 95, amount: 200_000 }];
    const full = computePayroll({ ...base, presentDates: present, lateMinutes: 0, attendanceTiers: tiers });
    expect(full.attendancePct).toBe(100);
    expect(full.attendanceBonus).toBe(300_000);
    expect(full.net).toBe(2_100_000 + 300_000);
    const none = computePayroll({ ...base, presentDates: [], lateMinutes: 0, attendanceTiers: tiers });
    expect(none.attendanceBonus).toBe(0);
  });
  it('bekor qilingan erta ketish jarimasi hisobga olinmaydi', () => {
    const r = computePayroll({ ...base, presentDates: present, lateMinutes: 0, earlyMinutes: 30, earlyPenaltyPerMin: 1_000, waived: ['early'] });
    expect(r.fines.early).toBe(30_000);
    expect(r.earlyFine).toBe(0);
  });
});

describe('dars jarimasi (o\'qituvchi)', () => {
  it('kechikkan daqiqalar va hududdan tashqarida tugatilgan darslar oylikdan ayriladi', () => {
    const r = computePayroll({ ...base, presentDates: monthDates('2026-11'), lessonLateMinutes: 30, lessonPenaltyPerMin: 1_000, lessonOutsideCount: 2, lessonOutsidePenalty: 10_000 });
    expect(r.lessonLateMin).toBe(30);
    expect(r.lessonFine).toBe(50_000);
    expect(r.fines.lesson).toBe(50_000);
    const zero = computePayroll({ ...base, presentDates: monthDates('2026-11'), lessonLateMinutes: 30 });
    expect(zero.lessonFine).toBe(0);
    expect(r.net).toBe(zero.net - 50_000);
  });
  it('bekor qilingan dars jarimasi hisobga olinmaydi', () => {
    const r = computePayroll({ ...base, presentDates: monthDates('2026-11'), lessonLateMinutes: 30, lessonPenaltyPerMin: 1_000, waived: ['lesson'] });
    expect(r.lessonFine).toBe(0);
    expect(r.fines.lesson).toBe(30_000);
  });
});

describe('haftalik so\'rovnoma jarimasi', () => {
  it('to\'ldirilmagan har o\'quvchi uchun oylikdan ayriladi', () => {
    const r = computePayroll({ ...base, presentDates: monthDates('2026-11'), weeklyReviewMissed: 3, weeklyReviewPenalty: 5_000 });
    expect(r.weeklyReviewMissed).toBe(3);
    expect(r.weeklyReviewFine).toBe(15_000);
    expect(r.fines.weekly_review).toBe(15_000);
    const zero = computePayroll({ ...base, presentDates: monthDates('2026-11'), weeklyReviewMissed: 3 });
    expect(zero.weeklyReviewFine).toBe(0);
    expect(r.net).toBe(zero.net - 15_000);
    const waived = computePayroll({ ...base, presentDates: monthDates('2026-11'), weeklyReviewMissed: 3, weeklyReviewPenalty: 5_000, waived: ['weekly_review'] });
    expect(waived.weeklyReviewFine).toBe(0);
  });
});

describe('oy o\'rtasida ishga kirgan', () => {
  it('oylik qolgan ish kunlari ulushiga bo\'linadi, demo pul ayriladi', () => {
    // 2026-11: dushanba-juma 21 ish kuni; 16-noyabr (dushanba) dan 11 ish kuni.
    const dates = monthDates('2026-11').filter((d) => d >= '2026-11-16');
    const r = computePayroll({ ...base, base: 2_100_000, since: '2026-11-16', presentDates: dates, probationDeduction: 300_000 });
    expect(r.baseFull).toBe(2_100_000);
    expect(r.base).toBe(1_100_000);
    expect(r.net).toBe(800_000);
  });
  it("kech kelish jarimasi bo'lingan oylikdan oshmaydi", () => {
    const dates = monthDates('2026-11').filter((d) => d >= '2026-11-16');
    const r = computePayroll({ ...base, base: 2_100_000, since: '2026-11-16', presentDates: dates, lateMinutes: 100_000, latePenaltyPerMin: 1_000 });
    expect(r.base).toBe(1_100_000);
    expect(r.lateDeduction).toBe(1_100_000);
    expect(r.net).toBe(0);
  });
  it('oy boshidan ishlagan xodimda oylik o\'zgarmaydi', () => {
    const r = computePayroll({ ...base, since: '2026-10-05', presentDates: monthDates('2026-11') });
    expect(r.base).toBe(2_100_000);
    expect(r.net).toBe(2_100_000);
  });
});

describe('vazifa muddati jarimasi', () => {
  it('muddatida bajarilmagan har vazifa uchun oylikdan ayriladi', () => {
    const r = computePayroll({ ...base, presentDates: monthDates('2026-11'), taskOverdue: 2, taskOverduePenalty: 20_000 });
    expect(r.taskOverdue).toBe(2);
    expect(r.taskFine).toBe(40_000);
    expect(r.fines.task).toBe(40_000);
    const zero = computePayroll({ ...base, presentDates: monthDates('2026-11'), taskOverdue: 2 });
    expect(zero.taskFine).toBe(0);
    expect(r.net).toBe(zero.net - 40_000);
    const waived = computePayroll({ ...base, presentDates: monthDates('2026-11'), taskOverdue: 2, taskOverduePenalty: 20_000, waived: ['task'] });
    expect(waived.taskFine).toBe(0);
    expect(computePayroll({ ...base, presentDates: monthDates('2026-11'), taskOverdue: -1, taskOverduePenalty: 20_000 }).taskFine).toBe(0);
  });
});
