/**
 * Fanga mos daraja nomlari. Bazada va hisoblarda daraja 1–4 raqami saqlanadi (imtihon natijasi
 * va guruh darajasi shu bo'yicha solishtiriladi), nomi faqat ko'rsatish uchun.
 */
const LANGUAGE = ['Beginner', 'Elementary', 'Pre-Intermediate', 'Intermediate']
const GENERAL = ['Boshlang‘ich', 'Asosiy', 'O‘rta', 'Yuqori']

const NAMES: Record<string, string[]> = {
	'Ingliz tili': LANGUAGE,
	'Turk tili': LANGUAGE,
	IELTS: ['Foundation', 'Band 5', 'Band 6', 'Band 7+'],
}

export const LEVEL_NUMBERS = [1, 2, 3, 4] as const

/** Fan uchun daraja nomlari ro'yxati (4 ta). */
export function levelNames(subject: string): string[] {
	return NAMES[subject] ?? GENERAL
}

/** Masalan, ("Ingliz tili", 2) → "Elementary". Raqam diapazonda bo'lmasa "N-daraja". */
export function levelName(subject: string, level: number): string {
	return levelNames(subject)[level - 1] ?? `${level}-daraja`
}
