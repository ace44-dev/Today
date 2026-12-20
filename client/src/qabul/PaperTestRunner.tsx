import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { CircleAlert, Clock3, FileCheck2, LoaderCircle, Maximize2, Moon, ShieldAlert, Sun } from 'lucide-react'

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
export default function PaperTestRunner({ sittingId, onSubmitted, lock = false }: { sittingId: number; onSubmitted: () => void; lock?: boolean }) {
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
		getSittingPaper(sittingId).then(
			loaded => {
				deadlineRef.current = loaded.remainingSec === null ? null : Date.now() + loaded.remainingSec * 1000
				setSecondsLeft(loaded.remainingSec)
				setRecordedIds(new Set(loaded.sections.flatMap(section => section.questions.filter(question => question.recorded).map(question => question.id))))
				setPaper(loaded)
			},
			cause => setLoadError(cause instanceof Error ? cause.message : 'Varaqni yuklab bölmadi.'),
		)
	}, [sittingId])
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
			await submitSitting(sittingId, answers)
			try {
				window.localStorage.removeItem(storeKey(sittingId))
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
	}, [sittingId, answers, onSubmitted])

	const examLock = useExamLock({
		enabled: lock && Boolean(paper) && !sent,
		sittingId,
		getAnswers: () => answersRef.current,
		onKicked: () => {
			try {
				window.localStorage.removeItem(storeKey(sittingId))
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

	const questions = useMemo(() => paper?.sections.flatMap(section => section.questions) ?? [], [paper])
	const numbers = useMemo(() => new Map(questions.map((question, index) => [question.id, index + 1])), [questions])
	const speakingIds = useMemo(() => new Set(paper?.sections.filter(section => section.skill === 'speaking').flatMap(section => section.questions.map(question => question.id)) ?? []), [paper])
	const isDone = (question: PaperQuestion) => (speakingIds.has(question.id) ? recordedIds.has(question.id) : isAnswered(answers[String(question.id)]))
	const unanswered = questions.filter(question => !isDone(question)).length
	const recording = busyIds.size > 0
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

	if (confirming) {
		return (
			<main className="exam-run-shell">
				<div className="exam-run-orbit" aria-hidden="true" />
				{header}
				<section className="exam-run-ready-card">
					<span className="exam-run-setup-icon"><FileCheck2 size={28} /></span>
					<span className="exam-run-kicker">TOPŞIRIŞ</span>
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
		<main className="exam-run-shell" aria-label={paper.title} data-theme={theme}>
			<div className="exam-run-orbit" aria-hidden="true" />
			{header}
			<section className="exam-run-quiz-card">
				<div className="exam-run-quiz-top">
					<div><span className="exam-run-kicker">{paper.subject}</span><strong>{paper.studentName}</strong><small>{paper.title}</small></div>
					{examLock.violations > 0 && <span className="exam-run-strikes" title="Ogohlantirishlar"><ShieldAlert size={15} /> {examLock.violations} / {MAX_VIOLATIONS}</span>}
					<button type="button" className="exam-view-toggle" onClick={toggleTheme} aria-label={theme === 'dark' ? 'Kunduzgi ko\u2019rinish' : 'Tungi ko\u2019rinish'} title={theme === 'dark' ? 'Kunduzgi ko\u2019rinish' : 'Tungi ko\u2019rinish'}>{theme === 'dark' ? <Sun size={20} /> : <Moon size={20} />}</button>
					{secondsLeft !== null && <span className={`exam-run-quiz-count ${secondsLeft <= 60 ? 'is-urgent' : ''}`} title="Qolgan vaqt"><Clock3 size={16} /> {clock(secondsLeft)}</span>}
				</div>
				{paper.sections.map(section => (
					<section key={section.id} className={`paper-section${section.passage ? ' has-passage' : ''}`}>
						{section.title && <h2>{section.title}</h2>}
						{section.instructions && <p className="paper-instructions"><RichText text={section.instructions} /></p>}
						{section.skill === 'listening' && section.audioUrl && <ListeningPlayer sittingId={sittingId} sectionId={section.id} src={section.audioUrl} />}
						{section.passage && <p className="paper-passage"><RichText text={section.passage} /></p>}
						<div className="paper-questions">
						{section.questions.map(question => {
							const number = numbers.get(question.id) ?? 0
							const given = answers[String(question.id)]
							return (
								<div key={question.id} className="paper-question">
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
										<SpeakingRecorder sittingId={sittingId} questionId={question.id} audioUrl={question.audioUrl} recorded={recordedIds.has(question.id)} onChange={state => markSpeaking(question.id, state)} />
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
					<span>{questions.length - unanswered} / {questions.length} javob berildi</span>
					<button type="button" className="exam-run-next" onClick={() => setConfirming(true)} disabled={recording} title={recording ? 'Ovoz yozilib bölguncha kuting' : undefined}>Topşiriş</button>
				</footer>
			</section>
			{lockOverlay}
		</main>
	)
}
