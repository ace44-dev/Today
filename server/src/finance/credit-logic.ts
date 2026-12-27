/**
 * Avans / Qarz so'rovi (sobiq "Kredit", foizsiz): ball yo'q, oddiy mezonlar tekshiriladi (ishlagan muddat, jarimalar, KPI).
 * Hamma qoida shu yerda (DB siz), `credit-logic.spec.ts` da sinalgan.
 */

/** Oylikdan ushlab bo'lmaydigan rollar (oylik varaqasi yo'q): avans berilmaydi. */
export const NO_CREDIT_ROLES = ['superadmin', 'support', 'tablet', 'branch', 'student'];
/** Boshlang'ich holatda avans berilmaydigan rollar (superadmin sozlamalarda o'zgartiradi). */
export const DEFAULT_DISABLED_ROLES = ['publisher', 'yurist'];
/** KPI hisobiga kiradigan rollar (kpi.dto dagi `KPI_ROLES` bilan bir xil). */
export const KPI_CREDIT_ROLES = ['manager', 'examiner', 'teacher', 'author', 'warehouse', 'branch', 'yurist', 'accountant', 'support_teacher', 'sales', 'hr', 'head_manager', 'project_manager'];
/** Oylik ushlanma xodim oylik asosining shu ulushidan oshmasligi kerak. */
export const MAX_INSTALLMENT_SHARE = 0.5;
export const LIMIT_STEP = 10_000;

export interface CreditSettings {
  disabledRoles: string[];
  minTenureMonths: number;
  /** So'nggi 3 oydagi jarimalar oylikning shu foizidan oshmasligi kerak. */
  maxFineShare: number;
  /** So'nggi 3 oydagi KPI kamida shu summa bo'lishi kerak (KPI'si bor lavozimlar uchun; 0 — manfiy bo'lmasa bo'ldi). */
  minKpi: number;
  maxMonths: number;
  maxMultiplier: number;
}

export const DEFAULT_SETTINGS: CreditSettings = {
  disabledRoles: DEFAULT_DISABLED_ROLES,
  minTenureMonths: 3,
  maxFineShare: 20,
  minKpi: 0,
  maxMonths: 6,
  maxMultiplier: 3,
};

const fmt = (value: number) => `${new Intl.NumberFormat('ru-RU').format(Math.round(value))} söm`;

export type CriterionKey = 'tenure' | 'fines' | 'kpi';
/** `ok: null` — bu lavozimga tegishli emas (hisobga olinmaydi). */
export interface Criterion { key: CriterionKey; label: string; ok: boolean | null; detail: string }

/** Mezonlar ro'yxati: xodim va rahbar nimadan o'tgani va nimadan o'tmaganini bir qarashda ko'radi. */
export function advanceCriteria(input: { tenureMonths: number; fines3m: number; kpi3m: number | null; basis: number; settings: CreditSettings }): Criterion[] {
  const { settings } = input;
  const fineCap = Math.round((input.basis * settings.maxFineShare) / 100);
  return [
    { key: 'tenure', label: 'Ishlagan muddati', ok: input.tenureMonths >= settings.minTenureMonths, detail: `${input.tenureMonths} oy (kamida ${settings.minTenureMonths} oy kerak)` },
    { key: 'fines', label: 'Jarimalar (so‘nggi 3 oy)', ok: input.fines3m <= fineCap, detail: `${fmt(input.fines3m)} (ruxsat: ${fmt(fineCap)} gaça, oylikning ${settings.maxFineShare}%)` },
    input.kpi3m === null
      ? { key: 'kpi', label: 'KPI (so‘nggi 3 oy)', ok: null, detail: 'Bu lavozimda KPI yöq' }
      : { key: 'kpi', label: 'KPI (so‘nggi 3 oy)', ok: input.kpi3m >= settings.minKpi, detail: `${fmt(input.kpi3m)} (kamida ${fmt(settings.minKpi)} kerak)` },
  ];
}

/** Eng ko'p summa: oylik × ko'paytma, 10 000 so'mga yaxlitlanadi. */
export const advanceLimit = (basis: number, multiplier: number) => Math.floor((basis * multiplier) / LIMIT_STEP) * LIMIT_STEP;

export interface EligibilityInput {
  role: string;
  active: boolean;
  settings: CreditSettings;
  basis: number;
  criteria: Criterion[];
  openLoan: boolean;
}

/** So'rov yubora oladimi; olmasa — sabablari (xodimga ko'rsatiladi). */
export function eligibility(input: EligibilityInput): { eligible: boolean; reasons: string[] } {
  const reasons: string[] = [];
  if (!input.active) reasons.push('Xodim faol emas.');
  if (NO_CREDIT_ROLES.includes(input.role) || input.settings.disabledRoles.includes(input.role)) reasons.push('Bu lavozimga avans berilmaydi.');
  if (input.openLoan) reasons.push('Sizda tugallanmagan avans yoki so‘rov bor.');
  if (input.basis <= 0) reasons.push('Oylik summangiz aniqlanmagan.');
  for (const c of input.criteria) {
    if (c.ok !== false) continue;
    if (c.key === 'tenure') reasons.push(`Kamida ${input.settings.minTenureMonths} oy işlagan bölişingiz kerak: ${c.detail}.`);
    else if (c.key === 'fines') reasons.push(`So‘nggi 3 oydagi jarimalar köp: ${c.detail}.`);
    else reasons.push(`KPI yetarli emas: ${c.detail}.`);
  }
  return { eligible: reasons.length === 0, reasons };
}

// ---- Qaytarish jadvali ----

export const addMonths = (month: string, delta: number) => {
  const [year, mon] = month.split('-').map(Number);
  const date = new Date(Date.UTC(year, mon - 1 + delta, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
};
export const monthIndex = (month: string) => {
  const [year, mon] = month.split('-').map(Number);
  return year * 12 + mon - 1;
};

/** Oylik bo'laklar: 1000 so'mga yuqoriga yaxlitlangan teng bo'laklar, oxirgisi qoldiq. */
export function installmentPlan(amount: number, months: number): number[] {
  const each = Math.ceil(amount / months / 1000) * 1000;
  const plan: number[] = [];
  let left = amount;
  for (let i = 0; i < months && left > 0; i++) {
    const part = i === months - 1 ? left : Math.min(each, left);
    plan.push(part);
    left -= part;
  }
  return plan;
}

/** Eng kichik muddat (oy), bunda birinchi bo'lak asosning ruxsat etilgan ulushidan oshmaydi; mumkin bo'lmasa null. */
export function minMonthsFor(amount: number, basis: number, maxMonths: number): number | null {
  for (let months = 1; months <= maxMonths; months++) {
    if (installmentPlan(amount, months)[0] <= basis * MAX_INSTALLMENT_SHARE) return months;
  }
  return null;
}

export interface LoanTerms { amount: number; months: number; firstMonth: string }

/** Shu oyda ushlanishi kerak summa: jadval bo'yicha shu oygacha yig'ilgan bo'lak minus avval ushlanganlar (kechikkan qism ham kiradi). */
export function dueFor(loan: LoanTerms, month: string, repaidBefore: number): number {
  const index = monthIndex(month) - monthIndex(loan.firstMonth);
  if (index < 0) return 0;
  const plan = installmentPlan(loan.amount, loan.months);
  const scheduled = plan.slice(0, index + 1).reduce((sum, part) => sum + part, 0);
  return Math.max(0, scheduled - repaidBefore);
}

/** Ushlanma yalpi oylikdan oshmaydi (oylik minusga tushmaydi): yetmagan qismi keyingi oyga o'tadi. */
export const deduction = (due: number, gross: number) => Math.max(0, Math.min(due, gross));
