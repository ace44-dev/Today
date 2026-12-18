import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { CheckCircle2, GraduationCap, Hourglass, KeyRound, Tablet as TabletIcon } from 'lucide-react'

import ExamTestRunner from './ExamTestRunner'
import PsychTest from './PsychTest'
import PaperTestRunner from './PaperTestRunner'
import SkillTestRunner from './SkillTestRunner'
import { ExamReadyCard, StudentLoginCard } from './StudentGate'
import type { SkillResult } from './flowTypes'
import { saveCefrResult, saveSurvey } from '../services/api'
import { logoutAdmin } from '../services/auth'
import { leaveTablet, pingTablet, releaseTablet, setTabletPhase, useTablets } from './tabletApi'
import './exam-test.css'

const PING_MS = 5000
const TABLET_NO_KEY = 'today_tablet_no'

/** Barcha planshet ekranlarida bir xil shisha sarlavha (menejer panelidagi topbar kabi). */
function TabletBar({ label }: { label?: string }) {
	return (
		<header className="exam-run-header">
			<div className="exam-run-brand"><span><GraduationCap size={20} /></span><div><small>TODAY TA’LIM</small><strong>Planşet paneli</strong></div></div>
			{label && <span className="exam-run-role"><i className="exam-run-live" aria-hidden="true" />{label}</span>}
		</header>
	)
}

/**
 * `/tablet` — bitta umumiy akkaunt bilan kirgandan keyin planshetlardan birini tanlash.
 * Boshqa qurilma ishlatayotgan (signal berib turgan) planshet "band" va tanlanmaydi;
 * shu qurilma oxirgi ishlatgan planshet bo'lsa, to'g'ridan-to'g'ri ochiladi.
 */
export function TabletPicker() {
	const [search] = useSearchParams()
	const { tablets: allTablets, loaded } = useTablets()
	// Tanlash oynasida faqat qabul planşetlari ko'rinadi.
	const tablets = allTablets.filter(tablet => tablet.kind === 'qabul')
	const saved = Number(window.localStorage.getItem(TABLET_NO_KEY))
	const savedTablet = tablets.find(tablet => tablet.id === saved)
	// Oxirgi ishlatilgan planshet hozir bo'sh (yoki shu qurilmaniki) bo'lsa, tanlash oynasi o'tkazib yuboriladi.
	if (!search.has('change') && savedTablet && (!savedTablet.online || savedTablet.mine)) return <Navigate to={`/tablet/${saved}`} replace />
	return (
		<main className="exam-run-shell">
			<div className="exam-run-orbit" aria-hidden="true" />
			<TabletBar label={allTablets[0]?.filialName ? `${allTablets[0].filialName} filiali` : undefined} />
			<section className="exam-run-ready-card">
				<span className="exam-run-setup-icon"><TabletIcon size={28} /></span>
				<h1>Planşetni tanlang</h1>
				<p>{search.get('busy') ? 'Bu planşetni boşqa qurilma işlatmoqda. Boşqasini tanlang.' : 'Böş planşetlardan birini tanlang. Band planşetni boşqa qurilma işlatmoqda.'}</p>
				{loaded && tablets.length === 0 && <p>Planşetlar röyxatini yuklab bölmadi.</p>}
				<div className="exam-run-ready-actions exam-run-picker">
					{tablets.map(tablet => {
						const busy = tablet.online && !tablet.mine
						const label = tablet.assignment ? `${tablet.assignment.studentName} testda` : busy ? 'band' : 'böş'
						return (
							<Link key={tablet.id} to={busy ? '#' : `/tablet/${tablet.id}`} onClick={event => busy && event.preventDefault()} aria-disabled={busy}>
								<button type="button" disabled={busy} title={label} className={tablet.assignment ? 'testing' : ''}>{tablet.name}<small>{label}</small></button>
							</Link>
						)
					})}
				</div>
			</section>
		</main>
	)
}

/** Server "bosqich orqaga qaytmaydi" desa — kerakli bosqichga allaqachon o'tilgan. */
const isPhaseAlreadyReached = (cause: unknown) => cause instanceof Error && cause.message.includes('orqaga')

/**
 * Planshetning alohida paneli. Kutish rejimida turadi; examiner o'z panelidan
 * "Testni boshlash" bosganda tasodifiy bo'sh planshetda test o'zi ochiladi.
 * Tartib: test (oddiy yoki CEFR) → qisqa so'rovnoma → rahmat → yana kutish.
 */
export default function TabletPage() {
	const params = useParams()
	const tabletId = Number(params.n)
	const valid = Number.isInteger(tabletId) && tabletId >= 1
	const navigate = useNavigate()
	const { tablets, loaded, refresh } = useTablets()
	const thisTablet = valid ? tablets.find(tablet => tablet.id === tabletId) : undefined
	const tabletName = thisTablet ? `${thisTablet.filialName} · ${thisTablet.name}` : `Planşet ${tabletId}`
	const assignment = thisTablet?.assignment ?? null
	const [paused, setPaused] = useState(false)
	const [showLogin, setShowLogin] = useState(false)
	const [saveError, setSaveError] = useState('')
	const retryRef = useRef<(() => void) | null>(null)

	/** Natijani serverga saqlaydi, so'ng keyingi bosqichga o'tadi. Xato bo'lsa, natija yo'qolmaydi: qayta urinish mumkin. */
	function finish(save: () => Promise<unknown>, next: 'psych' | 'done') {
		const run = () => {
			setSaveError('')
			save()
				// Bosqich allaqachon almashgan bo'lsa (qayta urinish) — xato emas; yangilashdagi xato natijani qayta saqlatmasin.
				.then(() => setTabletPhase(tabletId, next).catch(cause => { if (!isPhaseAlreadyReached(cause)) throw cause }))
				.then(() => { retryRef.current = null; return refresh().catch(() => undefined) })
				.catch(cause => {
					retryRef.current = run
					setSaveError(cause instanceof Error ? cause.message : 'Natijani saqlab bölmadi.')
				})
		}
		run()
	}

	useEffect(() => {
		if (!valid) return undefined
		let active = true
		const ping = () => pingTablet(tabletId).then(
			() => window.localStorage.setItem(TABLET_NO_KEY, String(tabletId)),
			(cause: unknown) => {
				if (!active) return
				const message = cause instanceof Error ? cause.message : ''
				// 409: planshetni boshqa qurilma ishlatmoqda
				if (message.includes('işlatmoqda')) navigate('/tablet?change=1&busy=1', { replace: true })
				// 404: bu planshet yo'q yoki boshqa filialniki (eski saqlangan raqam): saqlangan raqamni unutib, tanlash oynasiga
				else if (message.includes('opilmadi')) {
					window.localStorage.removeItem(TABLET_NO_KEY)
					navigate('/tablet?change=1', { replace: true })
				}
				// Boshqa xato (tarmoq uzilishi): keyingi signalda qayta uriniladi, planshet tanlovi saqlanadi.
			},
		)
		void ping()
		const timer = window.setInterval(() => void ping(), PING_MS)
		return () => {
			active = false
			window.clearInterval(timer)
			void leaveTablet(tabletId).catch(() => undefined)
		}
	}, [valid, tabletId, navigate])

	const phase = assignment?.phase
	useEffect(() => {
		if (phase !== 'done') return undefined
		const timer = window.setTimeout(() => void releaseTablet(tabletId).then(refresh, refresh), 8000)
		return () => window.clearTimeout(timer)
	}, [phase, tabletId, refresh])
	useEffect(() => setPaused(false), [assignment?.studentId])

	if (!valid) return <Navigate to="/tablet" replace />
	// Planşet bu hisobning filialida yo'q: o'chirilgan yoki boshqa filialniki. Sababini aytamiz.
	if (loaded && !thisTablet) {
		const ownFilial = tablets[0]?.filialName
		return (
			<main className="exam-run-shell">
				<div className="exam-run-orbit" aria-hidden="true" />
				<TabletBar label={ownFilial ? `${ownFilial} filiali` : undefined} />
				<section className="exam-run-ready-card">
					<span className="exam-run-setup-icon"><TabletIcon size={28} /></span>
					<h1>Bu planşet boşqa filialniki</h1>
					<p>{ownFilial ? `Bu qurilma ${ownFilial} filiali hisobi bilan kirgan, ` : ''}lekin ochilgan havola boşqa filial planşetiga olib boradi (yoki planşet o‘çirilgan). Qurilmani kerakli filial kodi bilan qayta ulang.</p>
					<div className="exam-run-ready-actions">
						<button type="button" onClick={() => { logoutAdmin(true); window.location.assign('/login') }}>Boşqa filial kodi bilan ulaş</button>
						<Link to="/tablet"><button type="button" className="exam-run-secondary">{ownFilial ? `${ownFilial} planşetlari` : 'Planşetlar'}</button></Link>
					</div>
				</section>
			</main>
		)
	}

	if (!assignment) {
		return (
			<main className="exam-run-shell">
				<div className="exam-run-orbit" aria-hidden="true" />
				<TabletBar label={tabletName} />
				{showLogin ? (
					<StudentLoginCard tabletId={tabletId} onLoggedIn={() => void refresh().catch(() => undefined)}>
						<div className="exam-run-ready-actions"><button type="button" className="exam-run-secondary" onClick={() => setShowLogin(false)}>Orqaga</button></div>
					</StudentLoginCard>
				) : (
					<section className="exam-run-ready-card">
						<span className="exam-run-setup-icon"><Hourglass size={28} /></span>
						<span className="exam-run-kicker">{tabletName.toUpperCase()}</span>
						<h1>Imtihonçi kutilmoqda</h1>
						<p>Imtihonçi testni özi boşlatadi, bu yerda özi oçiladi.</p>
						<div className="exam-run-ready-actions">
							<button type="button" className="exam-run-secondary" onClick={() => setShowLogin(true)}><KeyRound size={16} /> Imtihonga kiriş</button>
							<Link to="/tablet?change=1"><button type="button" className="exam-run-secondary">Planşetni almaştiriş</button></Link>
						</div>
					</section>
				)}
			</main>
		)
	}

	if (assignment.phase === 'done') {
		return (
			<main className="exam-run-shell">
				<div className="exam-run-orbit" aria-hidden="true" />
			<TabletBar label={tabletName} />
				<section className="exam-run-result-card">
					<span className="exam-run-result-icon"><CheckCircle2 size={30} /></span>
					<span className="exam-run-kicker">RAHMAT</span>
					<h1>{assignment.studentName}</h1>
					<p>Imtihon tugadi. Examinerga murojaat qiling.</p>
				</section>
			</main>
		)
	}

	// Guruh imtihoni: varaqni server beradi, topshirgach bosqich o'zi `done` bo'ladi (so'rovnoma yo'q).
	if (assignment.mode === 'paper' && assignment.sittingId) {
		// O'quvchi kirdi, lekin "Boshlash" bosmagan: qoidalar ko'rsatiladi. Boshlagach to'liq ekran qulfi ishlaydi.
		if (assignment.sittingStatus === 'waiting') {
			return (
				<main className="exam-run-shell">
					<div className="exam-run-orbit" aria-hidden="true" />
					<TabletBar label={tabletName} />
					<ExamReadyCard key={assignment.sittingId} sittingId={assignment.sittingId} studentName={assignment.studentName} title={assignment.subject} onStarted={() => void refresh().catch(() => undefined)} />
				</main>
			)
		}
		return <PaperTestRunner key={assignment.sittingId} sittingId={assignment.sittingId} lock onSubmitted={() => void refresh().catch(() => undefined)} />
	}

	if (assignment.phase === 'psych') {
		return (
			<>
		{saveError && <div role="alert" className="exam-run-banner"><span>{saveError}</span><button type="button" onClick={() => retryRef.current?.()}>Qayta uriniş</button></div>}
			<PsychTest
				studentName={assignment.studentName}
				onDone={answers => {
					// Barcha savollar o'chirilgan bo'lsa javob yo'q: serverga yubormay, testni yakunlaymiz.
					finish(() => (Object.keys(answers).length ? saveSurvey(assignment.studentId, answers) : Promise.resolve()), 'done')
				}}
			/>
			</>
		)
	}

	if (assignment.mode === 'cefr' && assignment.cefr) {
		const claimed = assignment.cefr
		return (
			<>
		{saveError && <div role="alert" className="exam-run-banner"><span>{saveError}</span><button type="button" onClick={() => retryRef.current?.()}>Qayta uriniş</button></div>}
			<SkillTestRunner
				key={assignment.studentId}
				studentName={assignment.studentName}
				level={claimed}
				onDone={(skills: SkillResult[]) => {
					finish(() => saveCefrResult(assignment.studentId, skills), 'psych')
				}}
			/>
			</>
		)
	}

	if (paused) {
		return (
			<main className="exam-run-shell">
				<div className="exam-run-orbit" aria-hidden="true" />
			<TabletBar label={tabletName} />
				<section className="exam-run-ready-card">
					<h1>Test töxtatildi</h1>
					<div className="exam-run-ready-actions"><button type="button" onClick={() => setPaused(false)}>Davom ettiriş</button></div>
				</section>
			</main>
		)
	}

	return (
		<ExamTestRunner
			key={assignment.studentId}
			studentId={assignment.studentId}
			onClose={finished => (finished ? void setTabletPhase(tabletId, 'psych').catch(() => undefined).then(refresh) : setPaused(true))}
		/>
	)
}
