/**
 * Anketa to'liqligi. Menejer anketani chala saqlashi mumkin; qancha to'ldirilgani
 * rang bilan ko'rinadi (KPI faqat to'liq anketa uchun hisoblanadi).
 */
export type IntakeCompletenessInput = {
  fullName: string;
  phone1: string;
  birthDate: string;
  grade: string;
  district: string;
  mahalla: string;
  street: string;
  houseNo: string;
  school: string;
  faculty?: string;
  fatherName: string;
  fatherJob: string;
  fatherPhone: string;
  motherName: string;
  motherJob: string;
  motherPhone: string;
  medium: string;
  source: string;
  courses?: string[];
  subjects?: string[];
};

export type CompletenessLevel = 'complete' | 'partial' | 'poor';

export type IntakeCompleteness = {
  filled: number;
  total: number;
  missing: string[];
  /** complete — hammasi, partial — 1-2 ta yetishmaydi, poor — 3 va undan ko'p. */
  level: CompletenessLevel;
};

/** Shu sondan ko'p yetishmasa anketa "qizil" bo'ladi. */
export const PARTIAL_MAX_MISSING = 2;

export const STUDENT_GRADE = 'Talaba';

const has = (value: unknown) => Boolean(String(value ?? '').trim());

/** Saqlash uchun majburiy maydonlar (klient `requiredMissing` bilan bir xil). */
export function missingRequired(row: {
  fullName: string; phone1: string; birthDate: string; grade: string; school: string;
  faculty?: string; medium: string; courses?: string[];
}): string[] {
  const checks: Array<[string, boolean]> = [
    ['ism-familiya', has(row.fullName)],
    ['asosiy telefon', has(row.phone1)],
    ['tug‘ilgan sana', has(row.birthDate)],
    ['sinf', has(row.grade)],
    ['o‘qish joyi', has(row.school)],
  ];
  if (row.grade === STUDENT_GRADE) checks.push(['fakultet', has(row.faculty)]);
  checks.push(['ta’lim tili', has(row.medium)], ['kurs', (row.courses?.length ?? 0) > 0]);
  return checks.filter(([, ok]) => !ok).map(([label]) => label);
}

export function intakeCompleteness(row: IntakeCompletenessInput): IntakeCompleteness {
  const checks: Array<[string, boolean]> = [
    ['ism-familiya', has(row.fullName)],
    ['asosiy telefon', has(row.phone1)],
    ['tug‘ilgan sana', has(row.birthDate)],
    ['sinf', has(row.grade)],
    ['tuman', has(row.district)],
    ['mahalla', has(row.mahalla)],
    ['ko‘cha', has(row.street)],
    ['uy raqami', has(row.houseNo)],
    ['o‘qish joyi', has(row.school)],
  ];
  if (row.grade === STUDENT_GRADE) checks.push(['fakultet', has(row.faculty)]);
  checks.push(
    ['kurs', (row.courses?.length ?? 0) > 0 || (row.subjects?.length ?? 0) > 0],
    ['ta’lim tili', has(row.medium)],
    ['otaning ismi', has(row.fatherName)],
    ['otaning ish joyi', has(row.fatherJob)],
    ['ota telefoni', has(row.fatherPhone)],
    ['onaning ismi', has(row.motherName)],
    ['onaning ish joyi', has(row.motherJob)],
    ['ona telefoni', has(row.motherPhone)],
    ['manba', has(row.source)],
  );
  const missing = checks.filter(([, ok]) => !ok).map(([label]) => label);
  return {
    filled: checks.length - missing.length,
    total: checks.length,
    missing,
    level: missing.length === 0 ? 'complete' : missing.length <= PARTIAL_MAX_MISSING ? 'partial' : 'poor',
  };
}
