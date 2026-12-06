import {
	TABLET_COUNT,
	type CefrLevel,
	type CefrOutcome,
	type ExamMode,
	type PsychSubmission,
	type QabulState,
	type Tablet,
	type TabletPhase,
} from './flowTypes'

/**
 * Namuna (mock) ombori. Backend tayyor bo'lguncha ma'lumot `localStorage`da
 * saqlanadi: menejer, examiner va planshet oynalari bir brauzerda bir-birining
 * o'zgarishini ko'radi. API ulanganda faqat shu fayl almashtiriladi
 * (qarang: docs/qabul.md).
 */
const STORAGE_KEY = 'today_qabul_mock_v1'
/** Planshet shuncha vaqt xabar bermasa "o'chiq" hisoblanadi. */
export const TABLET_ONLINE_MS = 15_000

const emptyTablets = (): Tablet[] =>
	Array.from({ length: TABLET_COUNT }, (_, index) => ({ id: index + 1, lastSeen: 0, assignment: null }))

const initial = (): QabulState => ({ claims: {}, schedule: {}, tablets: emptyTablets(), outcomes: {}, psych: {} })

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
			tablets: base.tablets.map(tablet => parsed.tablets?.find(saved => saved.id === tablet.id) ?? tablet),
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

const patchTablet = (state: QabulState, id: number, change: (tablet: Tablet) => Tablet): QabulState => ({
	...state,
	tablets: state.tablets.map(tablet => (tablet.id === id ? change(tablet) : tablet)),
})

export const isTabletOnline = (tablet: Tablet, now: number) => now - tablet.lastSeen < TABLET_ONLINE_MS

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

/** Planshet sahifasi: "men tirikman". */
export function pingTablet(id: number) {
	write(patchTablet(read(), id, tablet => ({ ...tablet, lastSeen: Date.now() })))
}

export type AssignInput = { studentId: string; studentName: string; subject: string; mode: ExamMode }
export type AssignResult = { ok: true; tabletId: number } | { ok: false; error: string }

/** Examiner: testni tasodifiy bo'sh (va yoniq) planshetda boshlaydi. */
export function assignRandomTablet(input: AssignInput): AssignResult {
	const state = read()
	if (state.tablets.some(tablet => tablet.assignment?.studentId === input.studentId)) {
		return { ok: false, error: 'Bu o‘quvchi allaqachon planshetda test topshiryapti.' }
	}
	const now = Date.now()
	const free = state.tablets.filter(tablet => !tablet.assignment && isTabletOnline(tablet, now))
	if (!free.length) return { ok: false, error: 'Bo‘sh planshet yo‘q. Planshet sahifasi ochiq va kutish rejimida ekanini tekshiring.' }
	const picked = free[Math.floor(Math.random() * free.length)]
	const cefr = input.mode === 'cefr' ? state.claims[input.studentId] ?? null : null
	if (input.mode === 'cefr' && !cefr) return { ok: false, error: 'CEFR darajasi kiritilmagan.' }
	write(patchTablet(state, picked.id, tablet => ({
		...tablet,
		assignment: { ...input, cefr, phase: 'test', startedAt: new Date().toISOString() },
	})))
	return { ok: true, tabletId: picked.id }
}

export function setTabletPhase(id: number, phase: TabletPhase) {
	write(patchTablet(read(), id, tablet => (tablet.assignment ? { ...tablet, assignment: { ...tablet.assignment, phase } } : tablet)))
}

export function releaseTablet(id: number) {
	write(patchTablet(read(), id, tablet => ({ ...tablet, assignment: null })))
}

export function saveOutcome(studentId: string, outcome: CefrOutcome) {
	const state = read()
	write({ ...state, outcomes: { ...state.outcomes, [studentId]: outcome } })
}

export function savePsych(studentId: string, submission: PsychSubmission) {
	const state = read()
	write({ ...state, psych: { ...state.psych, [studentId]: submission } })
}
