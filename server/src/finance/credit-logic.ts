/**
 * Xodim krediti (foizsiz): ball va limit hisobi, qaytarish jadvali. Hamma qoida shu yerda (DB siz), `credit-logic.spec.ts` da sinalgan.
 */

/** Oylikdan ushlab bo'lmaydigan rollar (oylik varaqasi yo'q): kredit berilmaydi. */
export const NO_CREDIT_ROLES = ['superadmin', 'support', 'tablet', 'branch', 'student'];
/** Boshlang'ich holatda kredit berilmaydigan rollar (superadmin sozlamalarda o'zgartiradi). */
export const DEFAULT_DISABLED_ROLES = ['publisher', 'yurist'];
/** Kredit KPI hisobiga kiradigan rollar (kpi.dto dagi `KPI_ROLES` bilan bir xil). */
export const KPI_CREDIT_ROLES = ['manager', 'examiner', 'teacher', 'author', 'warehouse', 'branch', 'yurist', 'accountant', 'support_teacher', 'sales', 'hr', 'head_manager', 'project_manager'];
/** Oylik ushlanma xodim oylik asosining shu ulushidan oshmasligi kerak. */
export const MAX_INSTALLMENT_SHARE = 0.5;
export const LIMIT_STEP = 10_000;

export const COMPONENT_KEYS = ['tenure', 'discipline', 'attendance', 'kpi', 'retention'] as const;
export type ComponentKey = (typeof COMPONENT_KEYS)[number];
export type Weights = Record<ComponentKey, number>;

export const COMPONENT_LABEL: Record<ComponentKey, string> = {
  tenure: 'Ishlagan muddati', discipline: 'Jarimalar', attendance: 'Davomat', kpi: 'KPI', retention: 'Saqlab qolish',
};

export interface CreditSettings {
  disabledRoles: string[];
  minTenureMonths: number;
  minScore: number;
  maxMonths: number;
  maxMultiplier: number;
  weights: Weights;
}

export const DEFAULT_SETTINGS: CreditSettings = {
  disabledRoles: DEFAULT_DISABLED_ROLES,
  minTenureMonths: 3,
  minScore: 50,
  maxMonths: 6,
  maxMultiplier: 3,
  weights: { tenure: 30, discipline: 25, attendance: 20, kpi: 25, retention: 20 },
};

const clamp01 = (value: number) => Math.max(0, Math.min(1, value));

/** Ishlagan muddati: 12 oyda to'liq ball. */
export const tenureValue = (months: number) => clamp01(months / 12);
/** Oxirgi 3 oydagi jarimalar asosning yarmiga yetsa — 0 ball. */
export const disciplineValue = (fines: number, basis: number) => (basis > 0 ? clamp01(1 - fines / (basis * 0.5)) : 1);
/** Har kelmagan kun 10%, har 60 daqiqa kechikish 5% kamaytiradi. */
export const attendanceValue = (absentDays: number, lateMinutes: number) => clamp01(1 - absentDays * 0.1 - (lateMinutes / 60) * 0.05);
/** O'rtacha oylik KPI asosning 10% iga yetsa — to'liq ball (manfiy bo'lsa 0). */
export const kpiValue = (averageKpi: number, basis: number) => (basis > 0 ? clamp01(averageKpi / (basis * 0.1)) : 0);
/** Saqlab qolish foizi (0–100). */
export const retentionValue = (percent: number) => clamp01(percent / 100);

export interface ScoreInput { key: ComponentKey; value: number | null; detail: string }
export interface ScorePart { key: ComponentKey; label: string; value: number | null; weight: number; detail: string }

/** Ball 0–100: ma'lumoti bor ko'rsatkichlar og'irligi bo'yicha o'rtacha (ma'lumot yo'qlari hisobga olinmaydi). */
export function computeScore(inputs: ScoreInput[], weights: Weights): { score: number | null; parts: ScorePart[] } {
  const parts: ScorePart[] = inputs.map((input) => ({ key: input.key, label: COMPONENT_LABEL[input.key], value: input.value, weight: weights[input.key], detail: input.detail }));
  const used = parts.filter((part) => part.value !== null && part.weight > 0);
  const total = used.reduce((sum, part) => sum + part.weight, 0);
  if (total === 0) return { score: null, parts };
  return { score: Math.round((used.reduce((sum, part) => sum + part.weight * (part.value as number), 0) / total) * 100), parts };
}

/** Limit: asos × ko'paytma × ball, 10 000 so'mga yaxlitlanadi. */
export const creditLimit = (basis: number, multiplier: number, score: number) => Math.floor((basis * multiplier * score) / 100 / LIMIT_STEP) * LIMIT_STEP;

export interface EligibilityInput {
  role: string;
  active: boolean;
  settings: CreditSettings;
  tenureMonths: number;
  basis: number;
  score: number | null;
  openLoan: boolean;
}

/** Kredit so'ray oladimi; olmasa — sabablari (xodimga ko'rsatiladi). */
export function eligibility(input: EligibilityInput): { eligible: boolean; reasons: string[] } {
  const reasons: string[] = [];
  if (!input.active) reasons.push('Xodim faol emas.');
  if (NO_CREDIT_ROLES.includes(input.role) || input.settings.disabledRoles.includes(input.role)) reasons.push('Bu lavozimga kredit berilmaydi.');
  if (input.openLoan) reasons.push('Sizda tugallanmagan kredit yoki so‘rov bor.');
  if (input.tenureMonths < input.settings.minTenureMonths) reasons.push(`Kamida ${input.settings.minTenureMonths} oy ishlagan bölişingiz kerak (hozir ${input.tenureMonths} oy).`);
  if (input.basis <= 0) reasons.push('Oylik summangiz aniqlanmagan.');
  if (input.score === null) reasons.push('Ball hisoblash uçun ma’lumot yetarli emas.');
  else if (input.score < input.settings.minScore) reasons.push(`Ballingiz ${input.score}: kamida ${input.settings.minScore} kerak.`);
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
