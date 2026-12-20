/**
 * Suhbatdagi narx hisobi (moliyachi oynasida ko'rsatish uchun). Server bilan bir xil formulalar:
 * `server/src/students/deal-pricing.ts`, yakuniy tekshiruv serverda.
 */
export const LESSONS_PER_MONTH = 12.5
const ROUND_TO = 1000

export type DiscountMode = 'none' | 'percent' | 'sum'

export function discountAmount(price: number, mode: DiscountMode, value: number): number {
	if (mode === 'none' || !(value > 0)) return 0
	return mode === 'percent' ? Math.round((price * value) / 100) : Math.round(value)
}

/** Boshlanish sanasidan oy oxirigacha taxminiy qolgan darslar: oyning qolgan ulushi × 12,5 (guruh kunlari bu bosqichda noma'lum). */
export function lessonsLeftInMonth(startDate: string): number {
	const [year, month, day] = startDate.split('-').map(Number)
	if (!year || !month || !day) return 0
	const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate()
	const daysLeft = Math.max(daysInMonth - day + 1, 0)
	return Math.min(LESSONS_PER_MONTH, Math.round((LESSONS_PER_MONTH * daysLeft) / daysInMonth))
}

export function quoteFirstMonth(monthly: number, startDate: string) {
	const remaining = lessonsLeftInMonth(startDate)
	const perLesson = monthly / LESSONS_PER_MONTH
	const raw = Math.min(monthly, remaining * perLesson)
	return { remaining, perLesson, suggested: Math.round(raw / ROUND_TO) * ROUND_TO }
}

export const localToday = () => new Date().toLocaleDateString('sv-SE')
