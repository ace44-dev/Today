import { useEffect, useState, type CSSProperties, type FormEvent } from 'react'
import { Expand, Hourglass, LoaderCircle, LogIn, LockKeyhole, ShieldAlert, Timer, UserRound } from 'lucide-react'

import { ApiError } from '../services/adminApi'
import { beginSitting, MAX_VIOLATIONS, tabletStudentLogin } from '../services/examEventsApi'

/** Planshet kutish rejimida: o'quvchi o'z kodi va paroli bilan kiradi (o'quvchi ilovasidagi bilan bir xil). */
export function StudentLoginCard({ tabletId, onLoggedIn, children }: { tabletId: number; onLoggedIn: () => void; children?: React.ReactNode }) {
	const [code, setCode] = useState('')
	const [password, setPassword] = useState('')
	const [busy, setBusy] = useState(false)
	const [error, setError] = useState('')
	/** Ko'p marta xato kiritilsa kirish yopiladi: server bergan soniyalar bo'yicha jonli taymer. */
	const [lock, setLock] = useState<{ end: number; total: number } | null>(null)
	const [now, setNow] = useState(() => Date.now())

	useEffect(() => {
		if (!lock) return undefined
		const timer = window.setInterval(() => {
			const current = Date.now()
			setNow(current)
			if (current >= lock.end) { setLock(null); setError('') }
		}, 250)
		return () => window.clearInterval(timer)
	}, [lock])

	async function submit(event: FormEvent) {
		event.preventDefault()
		if (busy) return
		setBusy(true)
		setError('')
		try {
			await tabletStudentLogin(tabletId, code.trim(), password)
			setPassword('')
			onLoggedIn()
		} catch (cause) {
			const seconds = cause instanceof ApiError && cause.status === 429 ? Number(cause.data.retryAfterSec) : 0
			if (seconds > 0) {
				const start = Date.now()
				setNow(start)
				setLock({ end: start + seconds * 1000, total: seconds })
				setPassword('')
				setError('')
			} else {
				setError(cause instanceof Error ? cause.message : 'Kirib bölmadi.')
			}
		} finally {
			setBusy(false)
		}
	}

	const left = lock ? Math.max(0, Math.ceil((lock.end - now) / 1000)) : 0
	const clock = `${String(Math.floor(left / 60)).padStart(2, '0')}:${String(left % 60).padStart(2, '0')}`

	return (
		<section className="exam-run-ready-card">
			<span className="exam-run-setup-icon"><Hourglass size={28} /></span>
			<span className="exam-run-kicker">PLANŞET {tabletId}</span>
			<h1>Imtihonga kiriş</h1>
			{lock ? (
				<div className="exam-lock-timer" role="timer" aria-label={`Kirish ${left} soniyadan keyin ochiladi`}>
					<div className="exam-lock-ring" style={{ '--left': `${(left / lock.total) * 100}%` } as CSSProperties}>
						<LockKeyhole size={22} aria-hidden="true" />
						<strong>{clock}</strong>
					</div>
					<p className="exam-lock-title">Ko‘p marta xato kiritildi</p>
					<p className="exam-lock-sub">Kirish vaqtincha yopildi. Taymer tugagach, kod va parolni qayta kiriting.</p>
				</div>
			) : (
				<>
					<p>Imtihonçi bergan kod va parolni kiriting.</p>
			<form className="exam-run-form" onSubmit={event => void submit(event)}>
				<label>Kod
					<input value={code} onChange={event => setCode(event.target.value.toUpperCase())} placeholder="IM-XXXXX" autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={20} required />
				</label>
				<label>Parol
					<input type="password" value={password} onChange={event => setPassword(event.target.value)} autoComplete="off" maxLength={100} required />
				</label>
				{error && <p className="exam-run-form-error" role="alert">{error}</p>}
				<div className="exam-run-ready-actions">
					<button type="submit" disabled={busy || !code.trim() || !password}>{busy ? <LoaderCircle size={18} className="is-spinning" /> : <LogIn size={18} />} Kiriş</button>
				</div>
			</form>
				</>
			)}
			{children}
		</section>
	)
}

/** O'quvchi kirdi, lekin hali boshlamadi: qoidalar va "Boshlash". Tugma bosilishida to'liq ekran so'raladi. */
export function ExamReadyCard({ studentName, title, sittingId, onStarted }: { studentName: string; title: string; sittingId: number; onStarted: () => void }) {
	const [busy, setBusy] = useState(false)
	const [error, setError] = useState('')

	async function start() {
		if (busy) return
		setBusy(true)
		setError('')
		// To'liq ekran faqat foydalanuvchi bosgan paytda so'raladi; rad etilsa, imtihon oynasi qayta so'raydi.
		if (typeof document.documentElement.requestFullscreen === 'function') {
			void document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => undefined)
		}
		try {
			await beginSitting(sittingId)
			onStarted()
		} catch (cause) {
			setError(cause instanceof Error ? cause.message : 'Boşlab bölmadi.')
			setBusy(false)
		}
	}

	return (
		<section className="exam-run-ready-card exam-run-gate">
			<span className="exam-run-setup-icon"><UserRound size={40} /></span>
			<span className="exam-run-kicker">TAYYORMISIZ?</span>
			<h1>{studentName}</h1>
			<p className="exam-run-gate-title">{title}</p>
			<ul className="exam-run-facts exam-run-gate-facts">
				<li><span><Expand size={30} /></span><b>Töliq ekran</b>Imtihon töliq ekranda ötadi.</li>
				<li><span><ShieldAlert size={30} /></span><b>Ogohlantirish</b>Oynadan çiqsangiz ogohlantirish beriladi. {MAX_VIOLATIONS} marta çiqsangiz, imtihondan çiqarilasiz.</li>
				<li><span><Timer size={30} /></span><b>Vaqt</b>“Boşlaş” bosilgandan keyin vaqt hisoblanadi.</li>
			</ul>
			{error && <p className="exam-run-form-error" role="alert" style={{ marginTop: 18 }}>{error}</p>}
			<div className="exam-run-ready-actions">
				<button type="button" onClick={() => void start()} disabled={busy}>{busy ? <LoaderCircle size={18} className="is-spinning" /> : null} Boşlaş</button>
			</div>
		</section>
	)
}
