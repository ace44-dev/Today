import { useState } from 'react'
import { Check, ClipboardList } from 'lucide-react'

import { PSYCH_QUESTIONS } from './psychQuestions'
import './exam-test.css'

/** Daraja testidan keyingi qisqa so'rovnoma (to'g'ri/noto'g'ri javob yo'q). */
export default function PsychTest({ studentName, onDone }: { studentName: string; onDone: (answers: Record<string, number>) => void }) {
	const [index, setIndex] = useState(0)
	const [answers, setAnswers] = useState<Record<string, number>>({})
	const question = PSYCH_QUESTIONS[index]
	const picked = answers[question.id]
	const isLast = index === PSYCH_QUESTIONS.length - 1

	return (
		<main className="exam-run-shell" aria-label="So‘rovnoma">
			<div className="exam-run-orbit" aria-hidden="true" />
			<header className="exam-run-header">
				<div className="exam-run-brand"><span><ClipboardList size={19} /></span><div><small>TODAY TA’LIM · QABUL</small><strong>Qisqa so‘rovnoma</strong></div></div>
			</header>
			<section className="exam-run-quiz-card">
				<div className="exam-run-quiz-top">
					<div><span className="exam-run-kicker">To‘g‘ri yoki noto‘g‘ri javob yo‘q</span><strong>{studentName}</strong></div>
					<span className="exam-run-quiz-count">{index + 1}<i> / {PSYCH_QUESTIONS.length}</i></span>
				</div>
				<div className="exam-run-quiz-progress"><span style={{ width: `${((index + 1) / PSYCH_QUESTIONS.length) * 100}%` }} /></div>
				<h1>{question.prompt}</h1>
				<div className="exam-run-answer-list">
					{question.options.map((option, optionIndex) => (
						<button type="button" key={option} className={picked === optionIndex ? 'selected' : ''} onClick={() => setAnswers(current => ({ ...current, [question.id]: optionIndex }))}>
							<i>{String.fromCharCode(65 + optionIndex)}</i><span>{option}</span>{picked === optionIndex && <Check size={19} />}
						</button>
					))}
				</div>
				<footer className="exam-run-quiz-footer">
					<span />
					<button type="button" disabled={picked === undefined} onClick={() => (isLast ? onDone(answers) : setIndex(current => current + 1))}>
						{isLast ? 'Yakunlash' : 'Keyingi savol'} <span>→</span>
					</button>
				</footer>
			</section>
		</main>
	)
}
