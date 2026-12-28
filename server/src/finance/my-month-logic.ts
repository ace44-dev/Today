/**
 * Yuqori paneldagi "mening oyim" uchun: jarima sabablari va bir-biriga mos 5 ta raqam
 * (Oylik + KPI − Jarima − Avans − boshqa ushlanmalar = Amaldagi pul).
 */
export interface FineItem { label: string; amount: number }
export interface PayrollAdjustment { kind: string; amount: number; note: string | null }

type Row = Record<string, number | null | undefined>;
const n = (row: Row, key: string) => Number(row[key] ?? 0) || 0;

/** hr_payroll ustuni → sabab matni (son bilan). */
const COLUMNS: Array<[string, (r: Row) => string]> = [
  ['absent_deduction', (r) => `Kelmagan kunlar (${n(r, 'absent_days')} kun)`],
  ['absent_fine', () => 'Kelmagan kun uçun jarima'],
  ['unpaid_deduction', (r) => `Haq tölanmaydigan ta’til (${n(r, 'unpaid_leave_days')} kun)`],
  ['leave_fine', (r) => `Ortiqça ta’til (${n(r, 'leave_extra_days')} kun)`],
  ['late_deduction', (r) => `Kech qoliş (${n(r, 'late_times')} marta, ${n(r, 'late_min')} daq.)`],
  ['early_fine', (r) => `Erta ketiş (${n(r, 'early_min')} daq.)`],
  ['break_fine', (r) => `Tanaffusdan kech qaytiş (${n(r, 'break_late_min')} daq.)`],
  ['no_checkout_fine', (r) => `Ketişni belgilamagan (${n(r, 'no_checkout_days')} kun)`],
  ['permit_fine', (r) => `Ruxsat bilan çiqib ketiş (${n(r, 'permit_min')} daq.)`],
  ['lesson_fine', (r) => `Darsga kech qoliş (${n(r, 'lesson_late_min')} daq.)`],
  ['weekly_review_fine', (r) => `Haftalik baholaş töldirilmagan (${n(r, 'weekly_review_missed')} marta)`],
  ['task_fine', (r) => `Vazifa muddati ötib ketgan (${n(r, 'task_overdue')} ta)`],
  ['exam_fine', (r) => `Imtihondan öta olmagan (${n(r, 'exam_fails')} ta)`],
  ['course_fine', (r) => `Yöriqnoma kursi (${n(r, 'course_fails')} ta)`],
  ['probation_deduction', () => 'Sinov muddati uşlanmasi'],
];

/** Jarima sabablari, kattasidan kichigiga. Mukofotlar bu yerga kirmaydi. */
export function fineItems(row: Row | null, adjustments: PayrollAdjustment[], kpiPenalties: FineItem[]): FineItem[] {
  const items: FineItem[] = [];
  if (row) for (const [key, label] of COLUMNS) if (n(row, key) > 0) items.push({ label: label(row), amount: n(row, key) });
  for (const a of adjustments) if (a.kind === 'deduction' && a.amount > 0) items.push({ label: a.note?.trim() || 'Qölda yozilgan jarima', amount: a.amount });
  for (const p of kpiPenalties) if (p.amount > 0) items.push({ label: `KPI dan olib qöyildi: ${p.label}`, amount: p.amount });
  return items.sort((a, b) => b.amount - a.amount);
}

export interface MonthInput {
  base: number; lessonPay: number; salary: number; fines: number; kpi: number; kpiPenalty: number;
  bonusAdj: number; deductionAdj: number; loan: number; advance: number; paid: number; remaining: number;
}

/** 5 ta raqam: pay (oylik), kpi (KPI va mukofot), fines, advance, other (kredit va oylikdan berilgani), current (amaldagi pul). */
export function monthParts(i: MonthInput) {
  return {
    pay: i.base + i.lessonPay,
    kpi: i.kpi + i.kpiPenalty + i.bonusAdj,
    fines: i.fines + i.deductionAdj + i.kpiPenalty,
    advance: i.advance,
    other: i.loan + (i.paid - i.advance),
    current: i.remaining,
  };
}
