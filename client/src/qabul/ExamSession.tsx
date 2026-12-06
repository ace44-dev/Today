import { useState } from 'react'
import { CheckCircle2 } from 'lucide-react'

import ExamTestRunner from './ExamTestRunner'
import PsychTest from './PsychTest'
import SkillTestRunner from './SkillTestRunner'
import type { CefrLevel, ExamMode, SkillResult } from './flowTypes'
import { saveOutcome, savePsych } from './qabulStore'
import './exam-test.css'

export type ExamSessionInfo = {
	studentId: string
	studentName: string
	subject: string
	mode: ExamMode
	cefr: CefrLevel | null
}

type Phase = 'test' | 'psych' | 'done'

/**
 * Examiner/menejer kabinetida ochiladigan to'liq ekranli test oynasi.
 * Tartib: test (oddiy yoki CEFR) → qisqa so'rovnoma → rahmat. `onExit` oynani yopadi.
 */
export default function ExamSession({ session, onExit }: { session: ExamSessionInfo; onExit: (finished: boolean) => void }) {
	const [phase, setPhase] = useState<Phase>('test')

	let body
	if (phase === 'done') {
		body = (
			<main className="exam-run-shell">
				<div className="exam-run-orbit" aria-hidden="true" />
				<section className="exam-run-result-card">
					<span className="exam-run-result-icon"><CheckCircle2 size={30} /></span>
					<span className="exam-run-kicker">RAHMAT</span>
					<h1>{session.studentName}</h1>
					<p>Imtihon tugadi.</p>
					<div className="exam-run-ready-actions"><button type="button" onClick={() => onExit(true)}>Yopish</button></div>
				</section>
			</main>
		)
	} else if (phase === 'psych') {
		body = (
			<PsychTest
				studentName={session.studentName}
				onDone={answers => {
					savePsych(session.studentId, { answers, finishedAt: new Date().toISOString() })
					setPhase('done')
				}}
			/>
		)
	} else if (session.mode === 'cefr' && session.cefr) {
		const claimed = session.cefr
		body = (
			<SkillTestRunner
				studentName={session.studentName}
				level={claimed}
				onDone={(skills: SkillResult[]) => {
					saveOutcome(session.studentId, {
						claimed,
						skills,
						confirmed: skills.every(skill => skill.correct / skill.total >= 0.6),
						finishedAt: new Date().toISOString(),
					})
					setPhase('psych')
				}}
			/>
		)
	} else {
		body = <ExamTestRunner studentId={session.studentId} onClose={finished => (finished ? setPhase('psych') : onExit(false))} />
	}

	return <div style={{ position: 'fixed', inset: 0, zIndex: 200, overflow: 'auto', background: '#fff' }}>{body}</div>
}
