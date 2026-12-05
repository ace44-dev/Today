import { useMemo, useRef, useState } from 'react'
import { Check, FileCheck2, Headphones, Volume2 } from 'lucide-react'

import type { CefrLevel, SkillName, SkillResult } from './flowTypes'
import { SKILL_BANK, SKILL_LABEL } from './skillBank'
import './exam-test.css'

const SKILLS: SkillName[] = ['listening', 'reading']
const MAX_PLAYS = 2

/**
 * CEFR (skill) testi: o'quvchi o'zini aytgan darajada listening va reading topshiradi.
 * Natija (skill bo'yicha to'g'ri javoblar) `onDone` orqali qaytadi.
 */
export default function SkillTestRunner({ studentName, level, onDone }: { studentName: string; level: CefrLevel; onDone: (results: SkillResult[]) => void }) {
	const [skillIndex, setSkillIndex] = useState(0)
	const [questionIndex, setQuestionIndex] = useState(0)
	const [answers, setAnswers] = useState<Record<string, number>>({})
	const [started, setStarted] = useState(false)
	const [plays, setPlays] = useState(0)
	const results = useRef<SkillResult[]>([])

	const skill = SKILLS[skillIndex]
	const passage = useMemo(() => SKILL_BANK[skill][level], [skill, level])
	const question = passage.questions[questionIndex]
	const key = `${skill}-${questionIndex}`
	const picked = answers[key]
	const isLast = questionIndex === passage.questions.length - 1

	function play() {
		if (plays >= MAX_PLAYS) return
		setPlays(count => count + 1)
		if (passage.audioUrl) {
			void new Audio(passage.audioUrl).play()
			return
		}
		if ('speechSynthesis' in window) {
			window.speechSynthesis.cancel()
			const utterance = new SpeechSynthesisUtterance(passage.text)
			utterance.lang = 'en-GB'
			utterance.rate = 0.9
			window.speechSynthesis.speak(utterance)
		}
	}

	function next() {
		if (picked === undefined) return
		if (!isLast) {
			setQuestionIndex(index => index + 1)
			return
		}
		const correct = passage.questions.filter((item, index) => answers[`${skill}-${index}`] === item.answer).length
		results.current = [...results.current, { skill, correct, total: passage.questions.length }]
		if (skillIndex === SKILLS.length - 1) {
			window.speechSynthesis?.cancel()
			onDone(results.current)
			return
		}
		setSkillIndex(index => index + 1)
		setQuestionIndex(0)
		setPlays(0)
		setStarted(false)
	}

	return (
		<main className="exam-run-shell" aria-label="CEFR testi">
			<div className="exam-run-orbit" aria-hidden="true" />
			<header className="exam-run-header">
				<div className="exam-run-brand"><span><FileCheck2 size={19} /></span><div><small>TODAY TA’LIM · QABUL</small><strong>CEFR testi · {level}</strong></div></div>
			</header>

			{!started ? (
				<section className="exam-run-ready-card">
					<span className="exam-run-setup-icon">{skill === 'listening' ? <Headphones size={28} /> : <FileCheck2 size={28} />}</span>
					<span className="exam-run-kicker">{skillIndex + 1} / {SKILLS.length} · {SKILL_LABEL[skill].toUpperCase()}</span>
					<h1>{studentName}</h1>
					<p className="exam-run-ready-instruction">
						{skill === 'listening' ? `Matn ${MAX_PLAYS} marta eshittiriladi. Quloqchin taqing.` : 'Matnni o‘qib, savollarga javob bering.'}
					</p>
					<div className="exam-run-ready-actions"><button type="button" onClick={() => setStarted(true)}>{SKILL_LABEL[skill]} boshlash <span>→</span></button></div>
				</section>
			) : (
				<section className="exam-run-quiz-card">
					<div className="exam-run-quiz-top">
						<div><span className="exam-run-kicker">{SKILL_LABEL[skill]}</span><strong>{studentName}</strong><small>{level}</small></div>
						<span className="exam-run-quiz-count">{questionIndex + 1}<i> / {passage.questions.length}</i></span>
					</div>
					{skill === 'listening' ? (
						<div className="exam-run-ready-actions">
							<button type="button" onClick={play} disabled={plays >= MAX_PLAYS}><Volume2 size={17} /> Eshitish ({MAX_PLAYS - plays} marta qoldi)</button>
						</div>
					) : (
						<p className="exam-run-ready-instruction">{passage.text}</p>
					)}
					<h1>{question.prompt}</h1>
					<div className="exam-run-answer-list">
						{question.choices.map((choice, index) => (
							<button type="button" key={choice} className={picked === index ? 'selected' : ''} onClick={() => setAnswers(current => ({ ...current, [key]: index }))}>
								<i>{String.fromCharCode(65 + index)}</i><span>{choice}</span>{picked === index && <Check size={19} />}
							</button>
						))}
					</div>
					<footer className="exam-run-quiz-footer">
						<span />
						<button type="button" onClick={next} disabled={picked === undefined}>
							{isLast ? (skillIndex === SKILLS.length - 1 ? 'Yakunlash' : 'Keyingi bo‘lim') : 'Keyingi savol'} <span>→</span>
						</button>
					</footer>
				</section>
			)}
		</main>
	)
}
