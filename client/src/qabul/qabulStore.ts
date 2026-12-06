import {
	type CefrLevel,
	type CefrOutcome,
	type PsychSubmission,
	type QabulState,
} from './flowTypes'

/**
 * Namuna (mock) ombori. Backend tayyor bo'lguncha ma'lumot `localStorage`da
 * saqlanadi: menejer, examiner va planshet oynalari bir brauzerda bir-birining
 * o'zgarishini ko'radi. API ulanganda faqat shu fayl almashtiriladi
 * (qarang: docs/qabul.md).
 */
const STORAGE_KEY = 'today_qabul_mock_v1'
const initial = (): QabulState => ({ claims: {}, schedule: {}, outcomes: {}, psych: {} })

let cachedRaw: string | null = null
let cachedState: QabulState = initial()
const listeners = new Set<() => void>()

function read(): QabulState {
	let raw: string | null = null
	try {
		raw = window.localStorage.getItem(STORAGE_KEY)
	} catch {
		/* localStorage yopiq — xotirada ishlaymiz */
	}
	if (raw === cachedRaw) return cachedState
	cachedRaw = raw
	try {
		const parsed = raw ? (JSON.parse(raw) as Partial<QabulState>) : {}
		const base = initial()
		cachedState = {
			claims: parsed.claims ?? base.claims,
			schedule: parsed.schedule ?? base.schedule,
			outcomes: parsed.outcomes ?? base.outcomes,
			psych: parsed.psych ?? base.psych,
		}
	} catch {
		cachedState = initial()
	}
	return cachedState
}

function write(next: QabulState) {
	cachedState = next
	try {
		cachedRaw = JSON.stringify(next)
		window.localStorage.setItem(STORAGE_KEY, cachedRaw)
	} catch {
		cachedRaw = null
	}
	listeners.forEach(listener => listener())
}

export const getQabulState = () => read()

export function subscribeQabul(listener: () => void) {
	listeners.add(listener)
	const onStorage = (event: StorageEvent) => {
		if (event.key === STORAGE_KEY) listener()
	}
	window.addEventListener('storage', onStorage)
	return () => {
		listeners.delete(listener)
		window.removeEventListener('storage', onStorage)
	}
}

/** Menejer: o'quvchi o'zini shu CEFR darajasida deb aytdi (bo'sh bo'lsa — o'chiriladi). */
export function saveCefrClaim(studentId: string, level: CefrLevel | '') {
	const state = read()
	const claims = { ...state.claims }
	if (level) claims[studentId] = level
	else delete claims[studentId]
	write({ ...state, claims })
}

/** Menejer: o'quvchiga qulay dars vaqtlari (bo'sh bo'lsa — o'chiriladi). */
export function saveSchedulePreference(studentId: string, slots: string[]) {
	const state = read()
	const schedule = { ...state.schedule }
	if (slots.length) schedule[studentId] = slots
	else delete schedule[studentId]
	write({ ...state, schedule })
}

export function saveOutcome(studentId: string, outcome: CefrOutcome) {
	const state = read()
	write({ ...state, outcomes: { ...state.outcomes, [studentId]: outcome } })
}

export function savePsych(studentId: string, submission: PsychSubmission) {
	const state = read()
	write({ ...state, psych: { ...state.psych, [studentId]: submission } })
}
