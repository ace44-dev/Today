/** Oylik hisob: toza funksiyalar (bazaga bog'liq emas). Sanalar YYYY-MM-DD. */

export type LeaveKind = 'vacation' | 'sick' | 'day_off' | 'unpaid';
export type LeaveSpan = { from: string; to: string; kind: LeaveKind };

const weekdayOf = (date: string) => ((new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7) + 1;

/** Oydagi barcha sanalar (YYYY-MM-DD). */
export function monthDates(month: string): string[] {
  const [year, mon] = month.split('-').map(Number);
  const count = new Date(Date.UTC(year, mon, 0)).getUTCDate();
  return Array.from({ length: count }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`);
}

/** Ta'til turi oylikdan ushlanadimi: faqat haq to'lanmaydigan ta'til. */
export const isUnpaidLeave = (kind: LeaveKind) => kind === 'unpaid';

/** Sana ta'til oralig'iga tushsa, shu ta'til turini qaytaradi (haq to'lanmaydigan ustun). */
export function leaveKindOn(date: string, spans: LeaveSpan[]): LeaveKind | null {
  let found: LeaveKind | null = null;
  for (const s of spans) {
    if (date >= s.from && date <= s.to) {
      if (isUnpaidLeave(s.kind)) return s.kind;
      found = s.kind;
    }
  }
  return found;
}

export type FineKind = 'late' | 'leave' | 'exam' | 'absent' | 'course' | 'early' | 'break' | 'no_checkout' | 'permit' | 'lesson' | 'weekly_review' | 'task';

export type PayrollInput = {
  month: string;
  /** Bugungi sana: undan boshlab (o'zi ham) kunlar hali o'tmagan hisoblanadi. */
  today: string;
  base: number;
  workDays: number[] | null;
  /** Ishga kirgan sana: undan oldingi kunlar hisoblanmaydi. */
  since: string | null;
  presentDates: string[];
  lateMinutes: number;
  /** Kech qolgan har daqiqa uchun jarima (söm) va oyiga kechiriladigan bepul daqiqalar. */
  latePenaltyPerMin?: number;
  lateFreeMin?: number;
  /** Jarimalar. Kech qolgan kunlar soni va har biri uchun summa. */
  lateTimes?: number;
  /** Har kech qolgan kunning daqiqalari (katta jarima chegarasi uchun). */
  lateDayMinutes?: number[];
  lateBigAfterMin?: number | null;
  lateBigPenalty?: number;
  latePenaltyPerTime?: number;
  /** Oyiga jarimasiz ta'til kunlari (null: cheklov yo'q) va undan oshgan har ish kuni uchun summa. Kasallik hisobga olinmaydi. */
  leaveFreeDays?: number | null;
  leavePenaltyPerDay?: number;
  /** Belgilangan foizdan past chiqqan imtihon/testlar soni va har biri uchun summa. */
  examFails?: number;
  examPenalty?: number;
  /** Kurs (yo'riqnoma) yakuniy imtihonidan o'tolmagan yoki topshirmagan holatlar soni va har biri uchun summa. */
  courseFails?: number;
  coursePenalty?: number;
  /** Ruxsatsiz kelmagan har ish kuni uchun jarima. */
  absentPenaltyPerDay?: number;
  /** Ruxsatsiz erta ketgan daqiqalar (tanaffus chiqarilgan) va har daqiqa narxi. */
  earlyMinutes?: number;
  earlyPenaltyPerMin?: number;
  /** Tanaffusdan kech qaytgan daqiqalar va har daqiqa narxi. */
  breakLateMinutes?: number;
  breakPenaltyPerMin?: number;
  /** Chiqiş belgilanmagan o'tgan kunlar va har kun uchun summa. */
  noCheckoutDays?: number;
  noCheckoutPenalty?: number;
  /** Ruxsat bilan (yengil): ruxsat bilan kech kelgan/erta ketgan daqiqalar va ruxsat bilan olingan dam olish kunlari. */
  permitMinutes?: number;
  permitPenaltyPerMin?: number;
  permitPenaltyPerDay?: number;
  /** O'qituvchi darslari: kech boshlangan daqiqalar va har daqiqa narxi; hududdan tashqarida tugatilgan darslar va har biri uchun summa. */
  lessonLateMinutes?: number;
  lessonPenaltyPerMin?: number;
  lessonOutsideCount?: number;
  lessonOutsidePenalty?: number;
  /** Haftalik so'rovnoma: to'ldirilmagan (o'quvchi × hafta) soni va har biri uchun jarima. */
  weeklyReviewMissed?: number;
  weeklyReviewPenalty?: number;
  /** Vazifalar: muddati shu oyda o'tgan va o'z vaqtida bajarilmagan vazifalar soni va har biri uchun jarima. */
  taskOverdue?: number;
  taskOverduePenalty?: number;
  /** Davomat KPI pog'onalari: davomat foizi `percent` ga yetsa `amount` qo'shiladi (eng yuqori yetgani). */
  attendanceTiers?: { percent: number; amount: number }[];
  /** Bekor qilingan (nohaq) jarima turlari: hisobga olinmaydi. */
  waived?: readonly FineKind[];
  leaves: LeaveSpan[];
  probationDeduction: number;
  adjustments: { kind: 'bonus' | 'deduction'; amount: number }[];
};

export type PayrollResult = {
  /** Oyning to'liq oyligi va shu oy uchun hisoblangan (oy o'rtasida boshlasa bo'lingan) oylik. */
  baseFull: number; base: number;
  planned: number; present: number; paidLeave: number; unpaidLeave: number; absent: number;
  lateMin: number; dayRate: number; absentDeduction: number; unpaidDeduction: number; lateDeduction: number;
  lateTimes: number; leaveExtraDays: number; leaveFine: number; examFails: number; examFine: number; absentFine: number;
  courseFails: number; courseFine: number;
  earlyMin: number; earlyFine: number; breakLateMin: number; breakFine: number; noCheckoutDays: number; noCheckoutFine: number;
  permitMin: number; permitDays: number; permitFine: number; lessonLateMin: number; lessonOutside: number; lessonFine: number; weeklyReviewMissed: number; weeklyReviewFine: number; taskOverdue: number; taskFine: number; attendancePct: number | null; attendanceBonus: number;
  /** Bekor qilinishidan oldingi jarimalar (tarix uchun). */
  fines: Record<FineKind, number>;
  probationDeduction: number; adjustmentsTotal: number; net: number; shortfall: number;
};

/** Oylikni tabeldan hisoblaydi: kelmagan va haq to'lanmaydigan ta'til kunlari kunlik stavka bo'yicha ushlanadi. */
export function computePayroll(input: PayrollInput): PayrollResult {
  const present = new Set(input.presentDates);
  let planned = 0;
  let presentDays = 0;
  let paidLeave = 0;
  let unpaidLeave = 0;
  let absent = 0;
  let fineLeave = 0;
  let permitDays = 0;
  let fullPlanned = 0;
  for (const date of monthDates(input.month)) {
    if (!input.workDays?.includes(weekdayOf(date))) continue;
    fullPlanned += 1;
    if (input.since && date < input.since) continue;
    planned += 1;
    if (present.has(date)) { presentDays += 1; continue; }
    const leave = leaveKindOn(date, input.leaves);
    if (leave) {
      if (isUnpaidLeave(leave)) unpaidLeave += 1; else paidLeave += 1;
      if (leave !== 'sick') fineLeave += 1;
      if (leave === 'day_off') permitDays += 1;
      continue;
    }
    if (date >= input.today) continue; // hali o'tmagan kun: kelmagan deb sanalmaydi
    absent += 1;
  }
  // Oy o'rtasida boshlagan: oylik shu oydagi ish kunlari ulushiga bo'linadi (oy boshidan ishlaganda o'zgarmaydi).
  const baseFull = input.base;
  const base = fullPlanned > 0 && planned < fullPlanned ? Math.round((baseFull * planned) / fullPlanned) : baseFull;
  const dayRate = fullPlanned > 0 ? Math.round(baseFull / fullPlanned) : 0;
  const absentDeduction = Math.min(base, absent * dayRate);
  const unpaidDeduction = Math.min(base - absentDeduction, unpaidLeave * dayRate);
  // Kunma-kun: chegaradan (masalan 60 daqiqa) kam bo'lsa har daqiqa uchun, chegaraga yetsa shu kun uchun bitta katta jarima.
  const bigAfter = input.lateBigAfterMin && input.lateBigAfterMin > 0 ? input.lateBigAfterMin : null;
  const days = input.lateDayMinutes ?? (input.lateMinutes > 0 ? [input.lateMinutes] : []);
  let smallMinutes = 0;
  let bigDays = 0;
  for (const m of days) {
    if (bigAfter && m >= bigAfter) bigDays += 1;
    else smallMinutes += m;
  }
  const billableLate = Math.max(0, smallMinutes - (input.lateFreeMin ?? 0));
  const lateByMinutes = Math.min(base - absentDeduction - unpaidDeduction,
    billableLate * (input.latePenaltyPerMin ?? 0) + bigDays * (input.lateBigPenalty ?? 0));
  const lateTimes = input.lateTimes ?? 0;
  const lateFixed = lateTimes * (input.latePenaltyPerTime ?? 0);
  const leaveExtraDays = input.leaveFreeDays == null ? 0 : Math.max(0, fineLeave - input.leaveFreeDays);
  const examFails = input.examFails ?? 0;
  const fines: Record<FineKind, number> = {
    late: lateByMinutes + lateFixed,
    leave: leaveExtraDays * (input.leavePenaltyPerDay ?? 0),
    exam: examFails * (input.examPenalty ?? 0),
    absent: absent * (input.absentPenaltyPerDay ?? 0),
    course: (input.courseFails ?? 0) * (input.coursePenalty ?? 0),
    early: (input.earlyMinutes ?? 0) * (input.earlyPenaltyPerMin ?? 0),
    break: (input.breakLateMinutes ?? 0) * (input.breakPenaltyPerMin ?? 0),
    no_checkout: (input.noCheckoutDays ?? 0) * (input.noCheckoutPenalty ?? 0),
    permit: (input.permitMinutes ?? 0) * (input.permitPenaltyPerMin ?? 0) + permitDays * (input.permitPenaltyPerDay ?? 0),
    lesson: Math.round(Math.max(0, input.lessonLateMinutes ?? 0) * Math.max(0, input.lessonPenaltyPerMin ?? 0)
      + Math.max(0, input.lessonOutsideCount ?? 0) * Math.max(0, input.lessonOutsidePenalty ?? 0)),
    weekly_review: Math.max(0, input.weeklyReviewMissed ?? 0) * Math.max(0, input.weeklyReviewPenalty ?? 0),
    task: Math.max(0, input.taskOverdue ?? 0) * Math.max(0, input.taskOverduePenalty ?? 0),
  };
  const waived = new Set(input.waived ?? []);
  const applied = (kind: FineKind) => (waived.has(kind) ? 0 : fines[kind]);
  const lateDeduction = applied('late');
  const leaveFine = applied('leave');
  const examFine = applied('exam');
  const absentFine = applied('absent');
  const courseFine = applied('course');
  const earlyFine = applied('early');
  const breakFine = applied('break');
  const noCheckoutFine = applied('no_checkout');
  const permitFine = applied('permit');
  const lessonFine = applied('lesson');
  const weeklyReviewFine = applied('weekly_review');
  const taskFine = applied('task');
  // Davomat foizi: kelgan kunlar / (kelgan + ruxsatsiz kelmagan); ta'til va hali o'tmagan kunlar hisoblanmaydi.
  const considered = presentDays + absent;
  const attendancePct = considered > 0 ? Math.round((presentDays / considered) * 1000) / 10 : null;
  const tier = attendancePct === null ? null
    : [...(input.attendanceTiers ?? [])].filter((t) => t.amount > 0 && attendancePct >= t.percent).sort((a, b) => b.percent - a.percent)[0] ?? null;
  const attendanceBonus = tier?.amount ?? 0;
  const adjustmentsTotal = input.adjustments.reduce((sum, a) => sum + (a.kind === 'bonus' ? a.amount : -a.amount), 0);
  const gross = base - absentDeduction - unpaidDeduction - lateDeduction - leaveFine - examFine - absentFine - courseFine
    - earlyFine - breakFine - noCheckoutFine - permitFine - lessonFine - weeklyReviewFine - taskFine + attendanceBonus + adjustmentsTotal;
  const afterProbation = gross - input.probationDeduction;
  return {
    baseFull, base, planned, present: presentDays, paidLeave, unpaidLeave, absent, lateMin: input.lateMinutes, dayRate,
    absentDeduction, unpaidDeduction, lateDeduction, lateTimes, leaveExtraDays, leaveFine, examFails, examFine, absentFine, fines,
    courseFails: input.courseFails ?? 0, courseFine,
    earlyMin: input.earlyMinutes ?? 0, earlyFine, breakLateMin: input.breakLateMinutes ?? 0, breakFine,
    noCheckoutDays: input.noCheckoutDays ?? 0, noCheckoutFine, permitMin: input.permitMinutes ?? 0, permitDays, permitFine,
    lessonLateMin: input.lessonLateMinutes ?? 0, lessonOutside: input.lessonOutsideCount ?? 0, lessonFine,
    weeklyReviewMissed: input.weeklyReviewMissed ?? 0, weeklyReviewFine,
    taskOverdue: Math.max(0, input.taskOverdue ?? 0), taskFine,
    attendancePct, attendanceBonus,
    probationDeduction: input.probationDeduction, adjustmentsTotal,
    net: Math.max(0, afterProbation), shortfall: Math.max(0, -afterProbation),
  };
}

/** Ta'til so'rovi kunlari soni (ikkala chekka ham kiradi). */
export function leaveDays(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000) + 1;
}
