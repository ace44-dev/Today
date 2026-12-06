import { useEffect, useState } from 'react'
import { Link, Navigate, useParams, useSearchParams } from 'react-router-dom'
import { CheckCircle2, Hourglass, Tablet as TabletIcon } from 'lucide-react'

import ExamTestRunner from './ExamTestRunner'
import PsychTest from './PsychTest'
import SkillTestRunner from './SkillTestRunner'
import { TABLET_COUNT, type SkillResult } from './flowTypes'
import { pingTablet, releaseTablet, saveOutcome, savePsych, setTabletPhase } from './qabulStore'
import { getAdminUser } from '../services/auth'
import { useQabul } from './useQabul'
import './exam-test.css'

const PING_MS = 5000
const TABLET_NO_KEY = 'today_tablet_no'

/** `/tablet` — planshet raqamini tanlash. */
export function TabletPicker() {
	const [search] = useSearchParams()
	// Akkauntga planshet raqami biriktirilgan bo'lsa, o'sha ochiladi.
	const assigned = getAdminUser()?.tabletNo
	const saved = !search.has('change') && assigned ? assigned : Number(window.localStorage.getItem(TABLET_NO_KEY))
	if (!search.has('change') && Number.isInteger(saved) && saved >= 1 && saved <= TABLET_COUNT) return <Navigate to={`/tablet/${saved}`} replace />
	return (
		<main className="exam-run-shell">
			<div className="exam-run-orbit" aria-hidden="true" />
			<section className="exam-run-ready-card">
				<span className="exam-run-setup-icon"><TabletIcon size={28} /></span>
				<h1>Planshet raqami</h1>
				<p>Bu qurilma qaysi planshet bo‘ladi?</p>
				<div className="exam-run-ready-actions">
					{Array.from({ length: TABLET_COUNT }, (_, index) => <Link key={index} to={`/tablet/${index + 1}`}><button type="button">{index + 1}</button></Link>)}
				</div>
			</section>
		</main>
	)
}

/**
 * Planshetning alohida paneli. Kutish rejimida turadi; examiner o'z panelidan
 * "Testni boshlash" bosganda tasodifiy bo'sh planshetda test o'zi ochiladi.
 * Tartib: test (oddiy yoki CEFR) → qisqa so'rovnoma → rahmat → yana kutish.
 */
export default function TabletPage() {
	const params = useParams()
	const tabletId = Number(params.n)
	const valid = Number.isInteger(tabletId) && tabletId >= 1 && tabletId <= TABLET_COUNT
	const state = useQabul()
	const assignment = valid ? state.tablets.find(tablet => tablet.id === tabletId)?.assignment ?? null : null
	const [paused, setPaused] = useState(false)

	useEffect(() => {
		if (!valid) return undefined
		window.localStorage.setItem(TABLET_NO_KEY, String(tabletId))
		pingTablet(tabletId)
		const timer = window.setInterval(() => pingTablet(tabletId), PING_MS)
		return () => window.clearInterval(timer)
	}, [valid, tabletId])

	const phase = assignment?.phase
	useEffect(() => {
		if (phase !== 'done') return undefined
		const timer = window.setTimeout(() => releaseTablet(tabletId), 8000)
		return () => window.clearTimeout(timer)
	}, [phase, tabletId])
	useEffect(() => setPaused(false), [assignment?.studentId])

	if (!valid) return <Navigate to="/tablet" replace />

	if (!assignment) {
		return (
			<main className="exam-run-shell">
				<div className="exam-run-orbit" aria-hidden="true" />
				<section className="exam-run-ready-card">
					<span className="exam-run-setup-icon"><Hourglass size={28} /></span>
					<span className="exam-run-kicker">PLANSHET {tabletId}</span>
					<h1>Kutilmoqda</h1>
					<p>Examiner testni boshlaganda bu yerda o‘zi ochiladi.</p>
				</section>
			</main>
		)
	}

	if (assignment.phase === 'done') {
		return (
			<main className="exam-run-shell">
				<div className="exam-run-orbit" aria-hidden="true" />
				<section className="exam-run-result-card">
					<span className="exam-run-result-icon"><CheckCircle2 size={30} /></span>
					<span className="exam-run-kicker">RAHMAT</span>
					<h1>{assignment.studentName}</h1>
					<p>Imtihon tugadi. Examinerga murojaat qiling.</p>
				</section>
			</main>
		)
	}

	if (assignment.phase === 'psych') {
		return (
			<PsychTest
				studentName={assignment.studentName}
				onDone={answers => {
					savePsych(assignment.studentId, { answers, finishedAt: new Date().toISOString() })
					setTabletPhase(tabletId, 'done')
				}}
			/>
		)
	}

	if (assignment.mode === 'cefr' && assignment.cefr) {
		const claimed = assignment.cefr
		return (
			<SkillTestRunner
				key={assignment.studentId}
				studentName={assignment.studentName}
				level={claimed}
				onDone={(skills: SkillResult[]) => {
					saveOutcome(assignment.studentId, {
						claimed,
						skills,
						confirmed: skills.every(skill => skill.correct / skill.total >= 0.6),
						finishedAt: new Date().toISOString(),
					})
					setTabletPhase(tabletId, 'psych')
				}}
			/>
		)
	}

	if (paused) {
		return (
			<main className="exam-run-shell">
				<div className="exam-run-orbit" aria-hidden="true" />
				<section className="exam-run-ready-card">
					<h1>Test to‘xtatildi</h1>
					<div className="exam-run-ready-actions"><button type="button" onClick={() => setPaused(false)}>Davom ettirish</button></div>
				</section>
			</main>
		)
	}

	return (
		<ExamTestRunner
			key={assignment.studentId}
			studentId={assignment.studentId}
			onClose={finished => (finished ? setTabletPhase(tabletId, 'psych') : setPaused(true))}
		/>
	)
}
