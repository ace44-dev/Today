import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { ArrowLeft, ArrowRight, BookOpen, CircleAlert, Clock3, FileCheck2, Headphones, LoaderCircle, Maximize2, Mic, Moon, PenLine, ShieldAlert, Sun } from 'lucide-react'

import RichText from '../components/RichText'
import ListeningPlayer from './ListeningPlayer'
import SpeakingRecorder from './SpeakingRecorder'
import { useExamLock } from './useExamLock'
import { listeningKeyPrefix } from './listeningStore'
import { assetUrl } from '../services/siteApi'
import { MAX_VIOLATIONS, getSittingPaper, submitSitting, type PaperQuestion, type SittingPaper } from '../services/examEventsApi'

type Answers = Record<string, number | string>

const storeKey = (sittingId: number) => `today_paper_answers_v1_${sittingId}`
const clock = (seconds: number) => `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`
const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F']
const isAnswered = (value: number | string | undefined) => (typeof value === 'string' ? value.trim() !== '' : value !== undefined)
/** Bir nechta variant javobi "0,2" ko'rinishida (tartiblangan) saqlanadi va yuboriladi. */
const toggleChoice = (current: number | string | undefined, index: number) => {
	const list = typeof current === 'string' ? current.split(',').filter(Boolean).map(Number) : []
	const next = list.includes(index) ? list.filter(value => value !== index) : [...list, index]
	return next.sort((a, b) => a - b).join(',')
}
const countWords = (text: string) => (text.trim() ? text.trim().split(/\s+/).length : 0)
const hasBlank = (prompt: string) => /_{3,}/.test(prompt)

/** O'quvchi kunduzgi yoki tungi ko'rinishni tanlaydi, tanlov qurilmada eslab qolinadi. */
type Theme = 'light' | 'dark'
const THEME_KEY = 'today_exam_theme_v1'
function loadTheme(): Theme {
	try { return window.localStorage.getItem(THEME_KEY) === 'dark' ? 'dark' : 'light' } catch { return 'light' }
}

const stageKey = (sittingId: number) => `today_paper_stage_v1_${sittingId}`
type StageState = { idx: number; startedAt: number | null }
function loadStage(sittingId: number): StageState {
	try {
		const raw = JSON.parse(window.localStorage.getItem(stageKey(sittingId)) ?? 'null') as { idx?: unknown; startedAt?: unknown } | null
		if (raw && typeof raw.idx === 'number') return { idx: Math.max(0, Math.floor(raw.idx)), startedAt: typeof raw.startedAt === 'number' ? raw.startedAt : null }
	} catch { /* buzilgan yozuv: boshidan */ }
	return { idx: 0, startedAt: null }
}
const SKILL_ICON: Record<string, typeof BookOpen> = { listening: Headphones, reading: BookOpen, writing: PenLine, speaking: Mic }
const SKILL_LABEL: Record<string, string> = { listening: 'Listening', reading: 'Reading', writing: 'Writing', speaking: 'Speaking' }

function loadAnswers(sittingId: number): Answers {
	try {
		const raw = window.localStorage.getItem(storeKey(sittingId))
		return raw ? (JSON.parse(raw) as Answers) : {}
	} catch {
		return {}
	}
}

/**
 * Guruh imtihoni (oraliq, yakuniy, mock): butun varaq bir sahifada. Vaqt serverdagi muddatga qarab sanaladi,
 * javoblar qurilmada saqlanadi (sahifa yangilansa yo'qolmaydi), muddat tugasa o'zi topshiriladi.
 */
/** Varaqni qayerdan olish va javobni qayerga yuborish: o'quvchi imtihoni (standart) yoki xodim imtihoni (Mini App). */
export type PaperRunnerSource = {
	getPaper: () => Promise<SittingPaper>
	submit: (answers: Answers) => Promise<unknown>
	upload?: (questionId: number, audio: Blob, durationSec: number) => Promise<unknown>
}

export default function PaperTestRunner({ sittingId, onSubmitted, lock = false, source }: { sittingId: number; onSubmitted: () => void; lock?: boolean; source?: PaperRunnerSource }) {
	const [paper, setPaper] = useState<SittingPaper | null>(null)
	const [loadError, setLoadError] = useState('')
	const [answers, setAnswers] = useState<Answers>(() => loadAnswers(sittingId))
	const [theme, setTheme] = useState<Theme>(loadTheme)
	const toggleTheme = () => setTheme(current => {
		const next: Theme = current === 'dark' ? 'light' : 'dark'
		try { window.localStorage.setItem(THEME_KEY, next) } catch { /* xotira to'la bo'lsa ham imtihon davom etadi */ }
		return next
	})
	const [secondsLeft, setSecondsLeft] = useState<number | null>(null)
	const [stage, setStage] = useState<StageState>(() => loadStage(sittingId))
	const [stageLeft, setStageLeft] = useState<number | null>(null)
	const [confirmNext, setConfirmNext] = useState(false)
	const advancedRef = useRef(-1)
	const [confirming, setConfirming] = useState(false)
	const [sending, setSending] = useState(false)
	const [sent, setSent] = useState(false)
	const [error, setError] = useState('')
	const deadlineRef = useRef<number | null>(null)
	const autoRef = useRef(false)
	const answersRef = useRef(answers)
	useEffect(() => { answersRef.current = answers })
	const [kickedOut, setKickedOut] = useState(false)
	/** Speaking: javobi yozilgan savollar va hozir yozilayotgan/yuklanayotganlar. */
	const [recordedIds, setRecordedIds] = useState<Set<number>>(new Set())
	const [busyIds, setBusyIds] = useState<Set<number>>(new Set())

	const load = useCallback(() => {
		setLoadError('')
		;(source ? source.getPaper() : getSittingPaper(sittingId)).then(
			loaded => {
				deadlineRef.current = loaded.remainingSec === null ? null : Date.now() + loaded.remainingSec * 1000
				setSecondsLeft(loaded.remainingSec)
				setRecordedIds(new Set(loaded.sections.flatMap(section => section.questions.filter(question => question.recorded).map(question => question.id))))
				setPaper(loaded)
			},
			cause => setLoadError(cause instanceof Error ? cause.message : 'Varaqni yuklab bölmadi.'),
		)
	}, [sittingId, source])
	useEffect(load, [load])

	useEffect(() => {
		try {
			window.localStorage.setItem(storeKey(sittingId), JSON.stringify(answers))
		} catch {
			/* xotira to'lgan bo'lsa ham test davom etadi */
		}
	}, [answers, sittingId])

	const submit = useCallback(async () => {
		setSending(true)
		setError('')
		try {
			await (source ? source.submit(answers) : submitSitting(sittingId, answers))
			try {
				window.localStorage.removeItem(storeKey(sittingId))
				window.localStorage.removeItem(stageKey(sittingId))
				Object.keys(window.localStorage).filter(name => name.startsWith(listeningKeyPrefix(sittingId))).forEach(name => window.localStorage.removeItem(name))
			} catch { /* e'tiborsiz */ }
			setSent(true)
			onSubmitted()
		} catch (cause) {
			setError(cause instanceof Error ? cause.message : 'Javoblarni yuborib bölmadi.')
			setConfirming(false)
		} finally {
			setSending(false)
		}
	}, [sittingId, answers, onSubmitted, source])

	const examLock = useExamLock({
		enabled: lock && Boolean(paper) && !sent,
		sittingId,
		getAnswers: () => answersRef.current,
		onKicked: () => {
			try {
				window.localStorage.removeItem(storeKey(sittingId))
				window.localStorage.removeItem(stageKey(sittingId))
				Object.keys(window.localStorage).filter(name => name.startsWith(listeningKeyPrefix(sittingId))).forEach(name => window.localStorage.removeItem(name))
			} catch { /* e'tiborsiz */ }
			setKickedOut(true)
			setSent(true)
			onSubmitted()
		},
	})

	useEffect(() => {
		if (!paper || sent) return undefined
		const timer = window.setInterval(() => {
			if (deadlineRef.current === null) return
			const left = Math.max(0, Math.ceil((deadlineRef.current - Date.now()) / 1000))
			setSecondsLeft(left)
			if (left === 0 && !autoRef.current) {
				autoRef.current = true
				void submit()
			}
		}, 1000)
		return () => window.clearInterval(timer)
	}, [paper, sent, submit])

	const stages = useMemo(() => paper?.stages ?? [], [paper])
	const staged = stages.length > 1
	const stageIdx = Math.min(stage.idx, Math.max(0, stages.length - 1))
	const stageSkill = staged ? stages[stageIdx].skill : null
	const lastStage = !staged || stageIdx >= stages.length - 1
	const stageSections = useMemo(() => {
		if (!paper) return []
		if (!staged) return paper.sections
		return paper.sections.filter(section => (stages.some(item => item.skill === section.skill) ? section.skill : stages[0].skill) === stageSkill)
	}, [paper, staged, stages, stageSkill])
	const [partState, setPartState] = useState({ stage: 0, part: 0 })
	const partIdx = partState.stage === stageIdx ? Math.min(partState.part, Math.max(0, stageSections.length - 1)) : 0
	const goPart = (index: number, questionId?: number) => {
		setPartState({ stage: stageIdx, part: index })
		if (questionId !== undefined) window.setTimeout(() => document.getElementById(`q-${questionId}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 80)
	}
	const advance = useCallback(() => {
		setConfirmNext(false)
		if (lastStage) { void submit(); return }
		setStage({ idx: stageIdx + 1, startedAt: null })
	}, [lastStage, stageIdx, submit])
	useEffect(() => {
		try { window.localStorage.setItem(stageKey(sittingId), JSON.stringify(stage)) } catch { /* xotira to'la bo'lsa ham imtihon davom etadi */ }
	}, [stage, sittingId])
	useEffect(() => {
		if (!paper || sent || !staged || stage.startedAt === null) return undefined
		const limit = stages[stageIdx].limitSec
		if (limit === null) return undefined
		const startedAt = stage.startedAt
		const timer = window.setInterval(() => {
			const left = Math.max(0, Math.ceil(limit - (Date.now() - startedAt) / 1000))
			setStageLeft(left)
			if (left === 0 && advancedRef.current !== stageIdx) { advancedRef.current = stageIdx; advance() }
		}, 1000)
		return () => window.clearInterval(timer)
	}, [paper, sent, staged, stage.startedAt, stages, stageIdx, advance])

	const questions = useMemo(() => paper?.sections.flatMap(section => section.questions) ?? [], [paper])
	const numbers = useMemo(() => new Map(questions.map((question, index) => [question.id, index + 1])), [questions])
	const speakingIds = useMemo(() => new Set(paper?.sections.filter(section => section.skill === 'speaking').flatMap(section => section.questions.map(question => question.id)) ?? []), [paper])
	const isDone = (question: PaperQuestion) => (speakingIds.has(question.id) ? recordedIds.has(question.id) : isAnswered(answers[String(question.id)]))
	const unanswered = questions.filter(question => !isDone(question)).length
	const recording = busyIds.size > 0
	const stageQuestions = useMemo(() => stageSections.flatMap(section => section.questions), [stageSections])
	const stageUnanswered = stageQuestions.filter(question => !isDone(question)).length
	const stageLimit = staged ? stages[stageIdx].limitSec : null
	const ringTotal = staged ? stageLimit : paper?.timeLimitMin ? paper.timeLimitMin * 60 : null
	const shownLeft = staged ? (stage.startedAt === null ? null : stageLeft ?? stageLimit) : secondsLeft
	const markSpeaking = useCallback((questionId: number, state: { recorded: boolean; busy: boolean }) => {
		setRecordedIds(current => { const next = new Set(current); if (state.recorded) next.add(questionId); else next.delete(questionId); return next })
		setBusyIds(current => { const next = new Set(current); if (state.busy) next.add(questionId); else next.delete(questionId); return next })
	}, [])
	const setAnswer = (question: PaperQuestion, value: number | string) => setAnswers(current => ({ ...current, [String(question.id)]: value }))

	const header = (
		<header className="exam-run-header">
			<div className="exam-run-brand"><span><FileCheck2 size={19} /></span><div><small>TODAY TA’LIM · IMTIHON</small><strong>{paper?.title ?? 'Imtihon'}</strong></div></div>
		</header>
	)

	if (loadError) {
		return (
			<main className="exam-run-shell">
				<div className="exam-run-orbit" aria-hidden="true" />
				{header}
				<section className="exam-run-ready-card">
					<span className="exam-run-setup-icon"><CircleAlert size={28} /></span>
					<h1>Varaq oçilmadi</h1>
					<p>{loadError}</p>
					<div className="exam-run-ready-actions"><button type="button" onClick={load}>Qayta uriniş</button></div>
				</section>
			</main>
		)
	}

	if (!paper || sent) {
		return (
			<main className="exam-run-shell">
				<div className="exam-run-orbit" aria-hidden="true" />
				{header}
				<section className="exam-run-ready-card">
					<span className="exam-run-setup-icon"><LoaderCircle size={28} className="is-spinning" /></span>
					<h1>{kickedOut ? 'Imtihondan çiqarildingiz' : sent ? 'Javoblar yuborildi' : 'Varaq yuklanmoqda…'}</h1>
					{kickedOut && <p>Imtihon oynasidan {MAX_VIOLATIONS} marta çiqdingiz. Şu paytgaçaki javoblaringiz topşirildi. Examinerga murojaat qiling.</p>}
				</section>
			</main>
		)
	}

	const lockOverlay = (examLock.needsFullscreen || examLock.warning) && (
		<div className="exam-lock" role="alertdialog" aria-modal="true" aria-labelledby="exam-lock-title">
			<div className="exam-lock-card">
				<span className="exam-run-setup-icon">{examLock.warning ? <ShieldAlert size={28} /> : <Maximize2 size={28} />}</span>
				<h1 id="exam-lock-title">{examLock.warning ? `Ogohlantirish: ${examLock.violations} / ${MAX_VIOLATIONS}` : 'Töliq ekran kerak'}</h1>
				<p>
					{examLock.warning
						? `Imtihon oynasidan çiqmang! Yana ${examLock.remaining} marta çiqsangiz, imtihondan çiqarilasiz va javoblaringiz şu holatda topşiriladi.`
						: 'Imtihon töliq ekranda ötadi. Davom etiş uçun tugmani bosing.'}
				</p>
				<button type="button" onClick={examLock.enter}>Davom ettiriş</button>
			</div>
		</div>
	)

	if (staged && stage.startedAt === null) {
		const label = SKILL_LABEL[stageSkill ?? ''] ?? 'Bölim'
		return (
			<main className="exam-run-shell" data-theme={theme} data-skill={stageSkill ?? undefined}>
				<div className="exam-run-orbit" aria-hidden="true" />
				{header}
				<section className="exam-run-ready-card exam-run-gate">
					<span className="exam-run-setup-icon">{(() => { const Icon = SKILL_ICON[stageSkill ?? ''] ?? FileCheck2; return <Icon size={44} /> })()}</span>
					<span className="exam-run-kicker">{stageIdx + 1}-bölim, {stages.length} tadan</span>
					<h1>{label}</h1>
					<ul className="exam-run-facts exam-run-gate-facts">
						<li><span><FileCheck2 size={26} /></span><b>{stageQuestions.length} ta savol</b>Bu bölimda</li>
						<li><span><Clock3 size={26} /></span><b>{stageLimit ? `${Math.round(stageLimit / 60)} daqiqa` : 'Vaqt çeklanmagan'}</b>Faqat şu bölim uçun</li>
						<li><span><ShieldAlert size={26} /></span><b>Qaytib bölmaydi</b>{stageSkill === 'listening' ? 'Audio bir marta eşittiriladi' : 'Keyingi bölimga ötgaç orqaga yöq'}</li>
					</ul>
					<div className="exam-run-ready-actions">
						<button type="button" onClick={() => setStage({ idx: stageIdx, startedAt: Date.now() })}>{label} ni boşlaş</button>
					</div>
				</section>
				{lockOverlay}
			</main>
		)
	}

	if (staged && confirmNext) {
		return (
			<main className="exam-run-shell" data-theme={theme} data-skill={stageSkill ?? undefined}>
				<div className="exam-run-orbit" aria-hidden="true" />
				{header}
				<section className="exam-run-ready-card">
					<span className="exam-run-setup-icon"><FileCheck2 size={28} /></span>
					<span className="exam-run-kicker">Keyingi bölim</span>
					<h1>{stageUnanswered ? `${stageUnanswered} ta savolga javob berilmagan` : 'Bu bölimdagi hamma savolga javob berildi'}</h1>
					<p>Keyingi bölimga ötgaç bu bölimga qaytib bölmaydi.</p>
					<div className="exam-run-ready-actions">
						<button type="button" className="exam-run-secondary" onClick={() => setConfirmNext(false)}>Qaytish</button>
						<button type="button" onClick={advance}>Davom etiş</button>
					</div>
				</section>
				{lockOverlay}
			</main>
		)
	}

	if (confirming) {
		return (
			<main className="exam-run-shell">
				<div className="exam-run-orbit" aria-hidden="true" />
				{header}
				<section className="exam-run-ready-card">
					<span className="exam-run-setup-icon"><FileCheck2 size={28} /></span>
					<span className="exam-run-kicker">Topşiriş</span>
					<h1>{unanswered ? `${unanswered} ta savolga javob berilmagan` : 'Hamma savolga javob berildi'}</h1>
					<p>Topşirgandan keyin javoblarni özgartirib bölmaydi.</p>
					<div className="exam-run-ready-actions">
						<button type="button" onClick={() => setConfirming(false)} disabled={sending}>Qaytiş</button>
						<button type="button" onClick={() => void submit()} disabled={sending}>{sending ? <LoaderCircle size={17} className="is-spinning" /> : null} Topşiriş</button>
					</div>
				</section>
				{lockOverlay}
			</main>
		)
	}

	return (
		<main className="exam-run-shell" aria-label={paper.title} data-theme={theme} data-skill={stageSkill ?? undefined}>
			<div className="exam-run-orbit" aria-hidden="true" />
			{header}
			<section className="exam-run-quiz-card">
				<div className="exam-run-quiz-top">
					<div><span className="exam-run-kicker">{paper.subject}</span><strong>{paper.studentName}</strong><small>{paper.title}</small></div>
					{examLock.violations > 0 && <span className="exam-run-strikes" title="Ogohlantirishlar"><ShieldAlert size={15} /> {examLock.violations} / {MAX_VIOLATIONS}</span>}
					<button type="button" className="exam-view-toggle" onClick={toggleTheme} aria-label={theme === 'dark' ? 'Kunduzgi ko’rinish' : 'Tungi ko’rinish'} title={theme === 'dark' ? 'Kunduzgi ko’rinish' : 'Tungi ko’rinish'}>{theme === 'dark' ? <Sun size={20} /> : <Moon size={20} />}</button>
					{shownLeft !== null && <span className={`exam-run-quiz-count ${shownLeft <= 60 ? 'is-urgent' : ''}`} style={{ '--p': `${ringTotal ? Math.max(0, Math.min(100, (shownLeft / ringTotal) * 100)) : 100}%` } as CSSProperties} title="Qolgan vaqt"><Clock3 size={16} /> {clock(shownLeft)}</span>}
				</div>
				{stageSections.filter((_, index) => index === partIdx).map(section => (
					<section key={section.id} data-skill={section.skill} className={`paper-section${section.passage ? ' has-passage' : ''}`}>
						{section.title && <h2>{section.title}</h2>}
						{section.instructions && <p className="paper-instructions"><RichText text={section.instructions} /></p>}
						{section.skill === 'listening' && section.audioUrl && <ListeningPlayer sittingId={sittingId} sectionId={section.id} src={section.audioUrl} />}
						{section.passage && <p className="paper-passage"><RichText text={section.passage} /></p>}
						<div className="paper-questions">
						{section.questions.map(question => {
							const number = numbers.get(question.id) ?? 0
							const given = answers[String(question.id)]
							return (
								<div key={question.id} id={`q-${question.id}`} className="paper-question">
									<h3><span>{number}</span><RichText text={question.prompt} /></h3>
									{question.imageUrl && <img className="paper-figure" src={assetUrl(question.imageUrl)} alt={`${number}-savol uchun rasm`} draggable={false} />}
									{question.kind === 'multi' ? (
										<div className="exam-run-answer-list" role="group" aria-label={`${number}-savol: bir nechta javobni belgilang`}>
											<small className="paper-multi-hint">Bir neçta javobni belgilang</small>
											{(question.options ?? []).map((option, index) => {
												const picked = typeof given === 'string' && given.split(',').includes(String(index))
												return (
													<button type="button" key={`${question.id}-${index}`} className={picked ? 'selected' : ''} aria-pressed={picked} onClick={() => setAnswer(question, toggleChoice(given, index))}>
														<i>{LETTERS[index] ?? index + 1}</i><span><RichText text={option} /></span>
													</button>
												)
											})}
										</div>
									) : question.kind === 'mcq' ? (
										<div className="exam-run-answer-list">
											{(question.options ?? []).map((option, index) => (
												<button type="button" key={`${question.id}-${index}`} className={given === index ? 'selected' : ''} aria-pressed={given === index} onClick={() => setAnswer(question, index)}>
													<i>{LETTERS[index] ?? index + 1}</i><span><RichText text={option} /></span>
												</button>
											))}
										</div>
									) : question.kind === 'open' && section.skill === 'speaking' ? (
										<SpeakingRecorder sittingId={sittingId} upload={source?.upload} questionId={question.id} audioUrl={question.audioUrl} recorded={recordedIds.has(question.id)} onChange={state => markSpeaking(question.id, state)} />
									) : question.kind === 'open' ? (
										<div className="paper-open">
											<textarea value={typeof given === 'string' ? given : ''} maxLength={8000} rows={12} spellCheck={false} placeholder="Javobingizni şu yerga yozing" aria-label={`${number}-topşiriq javobi`} onChange={event => setAnswer(question, event.target.value)} />
											<small>{countWords(typeof given === 'string' ? given : '')} söz</small>
										</div>
									) : (
										<input className="paper-short" type="text" maxLength={400} value={typeof given === 'string' ? given : ''} placeholder={hasBlank(question.prompt) ? 'Böş joy uçun javob' : 'Javobingizni yozing'} aria-label={`${number}-savol javobi`} onChange={event => setAnswer(question, event.target.value)} />
									)}
								</div>
							)
						})}
						</div>
					</section>
				))}
				{error && <p className="exam-run-error" role="alert"><CircleAlert size={16} />{error}</p>}
				<footer className="exam-run-quiz-footer">
					<nav className="exam-nav" aria-label="Savollar">{stageSections.map((section, index) => (
						<div key={section.id} className={`exam-nav-part${index === partIdx ? ' on' : ''}`}>
							{stageSections.length > 1 && <b>Part {index + 1}</b>}
							{section.questions.map(question => <button type="button" key={question.id} className={isDone(question) ? 'done' : ''} aria-label={`${numbers.get(question.id)}-savol${isDone(question) ? ', javob berilgan' : ''}`} onClick={() => goPart(index, question.id)}>{numbers.get(question.id)}</button>)}
						</div>
					))}</nav>
					{stageSections.length > 1 && <span className="exam-arrows"><button type="button" aria-label="Oldingi qism" disabled={partIdx <= 0} onClick={() => goPart(partIdx - 1)}><ArrowLeft size={20} /></button><button type="button" aria-label="Keyingi qism" disabled={partIdx >= stageSections.length - 1} onClick={() => goPart(partIdx + 1)}><ArrowRight size={20} /></button></span>}
					<span>{staged ? `${SKILL_LABEL[stageSkill ?? ''] ?? ''}: ${stageQuestions.length - stageUnanswered} / ${stageQuestions.length}` : `${questions.length - unanswered} / ${questions.length} javob berildi`}</span>
					<button type="button" className="exam-run-next" onClick={() => (lastStage ? setConfirming(true) : setConfirmNext(true))} disabled={recording} title={recording ? 'Ovoz yozilib bölguncha kuting' : undefined}>{lastStage ? 'Topşiriş' : 'Keyingi bölim'}</button>
				</footer>
			</section>
			{lockOverlay}
		</main>
	)
}
