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

export type FineKind = 'late' | 'leave' | 'exam' | 'absent' | 'course';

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
  /** Bekor qilingan (nohaq) jarima turlari: hisobga olinmaydi. */
  waived?: readonly FineKind[];
  leaves: LeaveSpan[];
  probationDeduction: number;
  adjustments: { kind: 'bonus' | 'deduction'; amount: number }[];
};

export type PayrollResult = {
  planned: number; present: number; paidLeave: number; unpaidLeave: number; absent: number;
  lateMin: number; dayRate: number; absentDeduction: number; unpaidDeduction: number; lateDeduction: number;
  lateTimes: number; leaveExtraDays: number; leaveFine: number; examFails: number; examFine: number; absentFine: number;
  courseFails: number; courseFine: number;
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
  for (const date of monthDates(input.month)) {
    if (input.since && date < input.since) continue;
    if (!input.workDays?.includes(weekdayOf(date))) continue;
    planned += 1;
    if (present.has(date)) { presentDays += 1; continue; }
    const leave = leaveKindOn(date, input.leaves);
    if (leave) {
      if (isUnpaidLeave(leave)) unpaidLeave += 1; else paidLeave += 1;
      if (leave !== 'sick') fineLeave += 1;
      continue;
    }
    if (date >= input.today) continue; // hali o'tmagan kun: kelmagan deb sanalmaydi
    absent += 1;
  }
  const dayRate = planned > 0 ? Math.round(input.base / planned) : 0;
  const absentDeduction = Math.min(input.base, absent * dayRate);
  const unpaidDeduction = Math.min(input.base - absentDeduction, unpaidLeave * dayRate);
  const billableLate = Math.max(0, input.lateMinutes - (input.lateFreeMin ?? 0));
  const lateByMinutes = Math.min(input.base - absentDeduction - unpaidDeduction, billableLate * (input.latePenaltyPerMin ?? 0));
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
  };
  const waived = new Set(input.waived ?? []);
  const applied = (kind: FineKind) => (waived.has(kind) ? 0 : fines[kind]);
  const lateDeduction = applied('late');
  const leaveFine = applied('leave');
  const examFine = applied('exam');
  const absentFine = applied('absent');
  const courseFine = applied('course');
  const adjustmentsTotal = input.adjustments.reduce((sum, a) => sum + (a.kind === 'bonus' ? a.amount : -a.amount), 0);
  const gross = input.base - absentDeduction - unpaidDeduction - lateDeduction - leaveFine - examFine - absentFine - courseFine + adjustmentsTotal;
  const afterProbation = gross - input.probationDeduction;
  return {
    planned, present: presentDays, paidLeave, unpaidLeave, absent, lateMin: input.lateMinutes, dayRate,
    absentDeduction, unpaidDeduction, lateDeduction, lateTimes, leaveExtraDays, leaveFine, examFails, examFine, absentFine, fines,
    courseFails: input.courseFails ?? 0, courseFine,
    probationDeduction: input.probationDeduction, adjustmentsTotal,
    net: Math.max(0, afterProbation), shortfall: Math.max(0, -afterProbation),
  };
}

/** Ta'til so'rovi kunlari soni (ikkala chekka ham kiradi). */
export function leaveDays(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000) + 1;
}
