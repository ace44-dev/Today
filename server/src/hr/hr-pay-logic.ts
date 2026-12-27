/** Maosh va sinov sozlamalari: 3 qatlam (xodim → lavozim → umumiy). Sof mantiq, bazasiz. */

export const PAY_FIELDS = [
  'monthlySalary', 'probationDays', 'probationDailyPay', 'testQuestionCount', 'passPercent', 'maxRetries', 'testIntervalDays',
  'latePenaltyPerMin', 'lateFreeMin', 'vacationDaysPerYear',
  'latePenaltyPerTime', 'leaveFreeDaysPerMonth', 'leavePenaltyPerDay', 'examMinPercent', 'examPenalty', 'absentPenaltyPerDay', 'courseExamPenalty', 'lateBigAfterMin', 'lateBigPenalty',
  'earlyPenaltyPerMin', 'breakPenaltyPerMin', 'noCheckoutPenalty', 'permitPenaltyPerMin', 'permitDayPenalty',
  'lessonLatePerMin', 'lessonOutsidePenalty', 'weeklyReviewPenalty', 'taskOverduePenalty',
] as const;

export type PayField = (typeof PAY_FIELDS)[number];

/** Pul va jarima maydonlari: faqat superadmin o'zgartiradi (HR yuborsa e'tiborga olinmaydi). */
export const SUPERADMIN_FIELDS: readonly PayField[] = [
  'monthlySalary', 'probationDailyPay', 'latePenaltyPerMin', 'lateFreeMin',
  'latePenaltyPerTime', 'leaveFreeDaysPerMonth', 'leavePenaltyPerDay', 'examMinPercent', 'examPenalty', 'absentPenaltyPerDay', 'courseExamPenalty', 'lateBigAfterMin', 'lateBigPenalty',
  'earlyPenaltyPerMin', 'breakPenaltyPerMin', 'noCheckoutPenalty', 'permitPenaltyPerMin', 'permitDayPenalty',
  'lessonLatePerMin', 'lessonOutsidePenalty', 'weeklyReviewPenalty', 'taskOverduePenalty',
];

/** Jarima maydonlari: hamma xodimga bitta (umumiy) qiymat, lavozim yoki xodim bo'yicha alohida emas. */
export const FINE_FIELDS: readonly PayField[] = [
  'latePenaltyPerMin', 'lateFreeMin', 'latePenaltyPerTime', 'leaveFreeDaysPerMonth', 'leavePenaltyPerDay', 'examMinPercent', 'examPenalty', 'absentPenaltyPerDay', 'courseExamPenalty', 'lateBigAfterMin', 'lateBigPenalty',
  'earlyPenaltyPerMin', 'breakPenaltyPerMin', 'noCheckoutPenalty', 'permitPenaltyPerMin', 'permitDayPenalty',
  'lessonLatePerMin', 'lessonOutsidePenalty', 'weeklyReviewPenalty', 'taskOverduePenalty',
];
export type PayLayer = Partial<Record<PayField, number | null>>;
export type PaySource = 'employee' | 'position' | 'global' | null;
export type ResolvedPay = Record<PayField, { value: number | null; source: PaySource }>;

/** Har maydon uchun eng pastdagi (xodim → lavozim → umumiy) bo'sh bo'lmagan qiymatni oladi. */
export function resolvePay(layers: { employee?: PayLayer; position?: PayLayer; global?: PayLayer }): ResolvedPay {
  const order: [PaySource, PayLayer | undefined][] = [
    ['employee', layers.employee], ['position', layers.position], ['global', layers.global],
  ];
  const out = {} as ResolvedPay;
  for (const field of PAY_FIELDS) {
    let found: { value: number | null; source: PaySource } = { value: null, source: null };
    for (const [source, layer] of order) {
      const value = layer?.[field];
      if (value !== null && value !== undefined) { found = { value: Number(value), source }; break; }
    }
    out[field] = found;
  }
  return out;
}

/** Sinov davrida yana to'lov yozish mumkinmi: faqat davr faol va kunlar limiti to'lmagan bo'lsa. */
export function canAccrue(input: { active: boolean; paidDays: number; days: number }): boolean {
  return input.active && input.paidDays < input.days;
}

/** Qayta urinishlar chegarasi: 1-davr + maxRetries ta qo'shimcha davr. */
export function canStartRound(input: { rounds: number; maxRetries: number }): boolean {
  return input.rounds < 1 + input.maxRetries;
}

/** Birinchi oy oyligidan sinov avansi ushlab qolinadi. Natija 0 dan past bo'lmaydi, yetmagan qismi `shortfall` da qoladi. */
export function netFirstMonth(input: { monthly: number; advance: number }): { net: number; shortfall: number } {
  const net = Math.max(0, input.monthly - input.advance);
  return { net, shortfall: Math.max(0, input.advance - input.monthly) };
}
