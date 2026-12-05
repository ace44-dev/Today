export const CEFR_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const
export type CefrLevel = (typeof CEFR_LEVELS)[number]

/** CEFR (skill) testi faqat shu fanlar uchun ixtiyoriy beriladi. */
export const CEFR_SUBJECTS = ['Ingliz tili', 'IELTS']
export const hasCefrSubject = (subjects: string[]) => subjects.some(subject => CEFR_SUBJECTS.includes(subject))

export const TABLET_COUNT = 5

/** `placement` — darajani aniqlaydigan oddiy test (server), `cefr` — skill testlari (listening, reading). */
export type ExamMode = 'placement' | 'cefr'
export type TabletPhase = 'test' | 'psych' | 'done'

export type TabletAssignment = {
	studentId: string
	studentName: string
	subject: string
	mode: ExamMode
	cefr: CefrLevel | null
	phase: TabletPhase
	startedAt: string
}

export type Tablet = {
	id: number
	/** Planshet sahifasi oxirgi marta shu vaqtda "tirik" ekanini bildirgan (ms). */
	lastSeen: number
	assignment: TabletAssignment | null
}

export type SkillName = 'listening' | 'reading'

export type SkillResult = {
	skill: SkillName
	correct: number
	total: number
}

export type CefrOutcome = {
	claimed: CefrLevel
	skills: SkillResult[]
	/** Ikkala skill ham 60%+ bo'lsa — aytilgan daraja tasdiqlangan. */
	confirmed: boolean
	finishedAt: string
}

export type PsychSubmission = {
	/** savol id -> tanlangan variant indeksi */
	answers: Record<string, number>
	finishedAt: string
}

export type QabulState = {
	/** Menejer yozgan: o'quvchi o'zini shu CEFR darajasida deb aytdi. */
	claims: Record<string, CefrLevel>
	tablets: Tablet[]
	outcomes: Record<string, CefrOutcome>
	psych: Record<string, PsychSubmission>
}
