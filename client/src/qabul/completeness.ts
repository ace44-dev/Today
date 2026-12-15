import { STUDENT_GRADE, type StudentForm } from './student'

/**
 * Anketa to'liqligi: server bilan bir xil qoidalar (`server/src/students/completeness.ts`).
 * Chala anketa ham saqlanadi; to'liqlik rang bilan ko'rinadi.
 */
export type CompletenessLevel = 'complete' | 'partial' | 'poor'
export type Completeness = { filled: number; total: number; missing: string[]; level: CompletenessLevel }

/** Shu sondan ko'p yetishmasa anketa "qizil" bo'ladi. */
export const PARTIAL_MAX_MISSING = 2

const has = (value: unknown) => Boolean(String(value ?? '').trim())

export function formCompleteness(form: StudentForm): Completeness {
	const checks: Array<[string, boolean]> = [
		['ism-familiya', has(form.full_name)],
		['asosiy telefon', has(form.phone1)],
		['tug‘ilgan sana', has(form.birth_date)],
		['sinf', has(form.grade)],
		['tuman', has(form.district)],
		['mahalla', has(form.mahalla)],
		['ko‘cha', has(form.street)],
		['uy raqami', has(form.house_no)],
		['o‘qish joyi', has(form.school)],
	]
	if (form.grade === STUDENT_GRADE) checks.push(['fakultet', has(form.faculty)])
	checks.push(
		['kurs', form.courses.length > 0],
		['ta’lim tili', has(form.medium)],
		['otaning ismi', has(form.father_name)],
		['otaning ish joyi', has(form.father_job)],
		['ota telefoni', has(form.father_phone)],
		['onaning ismi', has(form.mother_name)],
		['onaning ish joyi', has(form.mother_job)],
		['ona telefoni', has(form.mother_phone)],
		['manba', has(form.source)],
	)
	const missing = checks.filter(([, ok]) => !ok).map(([label]) => label)
	return {
		filled: checks.length - missing.length,
		total: checks.length,
		missing,
		level: missing.length === 0 ? 'complete' : missing.length <= PARTIAL_MAX_MISSING ? 'partial' : 'poor',
	}
}

/**
 * Saqlash uchun majburiy maydonlar: "Asosiy ma'lumotlar" va "O'qish va kurslar" bo'limlari.
 * Manzil, ota-ona va manba chala qolishi mumkin (ular faqat to'liqlik rangiga ta'sir qiladi).
 * Server bilan bir xil: `server/src/students/completeness.ts` `missingRequired`.
 */
export function requiredMissing(form: StudentForm): string[] {
	const checks: Array<[string, boolean]> = [
		['ism-familiya', has(form.full_name)],
		['asosiy telefon', has(form.phone1)],
		['tug‘ilgan sana', has(form.birth_date)],
		['sinf', has(form.grade)],
		['o‘qish joyi', has(form.school)],
	]
	if (form.grade === STUDENT_GRADE) checks.push(['fakultet', has(form.faculty)])
	checks.push(['ta’lim tili', has(form.medium)], ['kurs', form.courses.length > 0])
	return checks.filter(([, ok]) => !ok).map(([label]) => label)
}

export const LEVEL_LABEL: Record<CompletenessLevel, string> = { complete: 'To‘liq', partial: 'Deyarli to‘liq', poor: 'Chala' }

/** Daraja ranglari (Tailwind): matn/fon/ramka/progress. */
export const LEVEL_STYLE: Record<CompletenessLevel, { chip: string; bar: string; text: string }> = {
	complete: { chip: 'bg-green-50 text-green-700 ring-green-200', bar: 'bg-emerald-500', text: 'text-green-700' },
	partial: { chip: 'bg-amber-50 text-amber-800 ring-amber-200', bar: 'bg-amber-500', text: 'text-amber-700' },
	poor: { chip: 'bg-red-50 text-red-700 ring-red-200', bar: 'bg-red-500', text: 'text-red-700' },
}
