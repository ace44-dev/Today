'use client'

import { parseStudentTranscript } from '../qabul/localParser'
import type { TestQuestion } from '../qabul/questions'
import { getExamTest } from '../services/academicApi'
import { EMPTY_FORM, type StudentForm } from '../qabul/student'
import { Children, cloneElement, isValidElement, useEffect, useRef, useState } from 'react'
import { submitStudentIntake, submitStudentTestResult } from '../services/api'
import '../qabul/qabul.css'

const SUBJECTS = [
	'Ona tili va adabiyoti', 'Fizika', 'Rus tili va adabiyoti', 'IELTS',
	'Tarix', 'Biologiya', 'Huquq', 'Geografiya', 'Matematika', 'Kimyo',
	'Ingliz tili', 'Turk tili',
]
const SOURCES = ['Telegram', 'Instagram', 'Televidenie', "Do'stimdan"]
const GRADE_OPTIONS = [
	...Array.from({ length: 11 }, (_, index) => `${index + 1}-sinf`),
	'Tayyorlov sinfi', 'Maktabni tamomlagan', 'Talaba',
]
const KHOREZM_DISTRICTS = [
	'Urganch shahri', 'Xiva shahri', 'Bog‘ot tumani', 'Gurlan tumani', 'Qo‘shko‘pir tumani',
	'Urganch tumani', 'Xazorasp tumani', 'Tuproqqal’a tumani', 'Xonqa tumani', 'Xiva tumani',
	'Shovot tumani', 'Yangiariq tumani', 'Yangibozor tumani',
]
type Stage = 'record' | 'review' | 'saved' | 'test'

export type ExamStudent = { id: string; fullName: string; subjects: string[] }
type AdmissionsPageProps = {
	mode: 'register' | 'exam'
	student?: ExamStudent
	onExit: () => void
}
type TestMode = 'select' | 'quiz' | 'result'

type SpeechAlternativeLike = { transcript: string }
type SpeechResultLike = { isFinal: boolean; 0: SpeechAlternativeLike }
type SpeechResultEventLike = { resultIndex: number; results: ArrayLike<SpeechResultLike> }
type SpeechRecognitionLike = {
	lang: string
	continuous: boolean
	interimResults: boolean
	onresult: ((event: SpeechResultEventLike) => void) | null
	onerror: ((event: { error: string }) => void) | null
	onend: (() => void) | null
	start: () => void
	stop: () => void
}
type SpeechWindow = Window & {
	SpeechRecognition?: new () => SpeechRecognitionLike
	webkitSpeechRecognition?: new () => SpeechRecognitionLike
}

export default function AdmissionsPage({ mode, student, onExit }: AdmissionsPageProps) {
	const isExam = mode === 'exam'
	const [stage, setStage] = useState<Stage>(isExam ? 'test' : 'record')
	const [transcript, setTranscript] = useState('')
	const [saving, setSaving] = useState(false)
	const [listening, setListening] = useState(false)
	const [speechMessage, setSpeechMessage] = useState('')
	const [error, setError] = useState('')
	const [form, setForm] = useState<StudentForm>(isExam && student ? { ...EMPTY_FORM, full_name: student.fullName, subjects: student.subjects } : EMPTY_FORM)
	const [testMode, setTestMode] = useState<TestMode>('select')
	const [testSubject, setTestSubject] = useState<string | null>(null)
	const [questions, setQuestions] = useState<TestQuestion[]>([])
	const [loadingTest, setLoadingTest] = useState(false)
	const [testError, setTestError] = useState('')
	const [questionIndex, setQuestionIndex] = useState(0)
	const [quizAnswers, setQuizAnswers] = useState<number[]>([])
	const [stoppedByThreshold, setStoppedByThreshold] = useState(false)
	const [savedStudentId, setSavedStudentId] = useState<string | null>(isExam && student ? student.id : null)
	const [testSaveStatus, setTestSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
	const recognitionRef = useRef<SpeechRecognitionLike | null>(null)

	const missingFields = getMissingFields(form)
	const currentQuestion = questions[questionIndex]
	const quizScore = questions.reduce((score, question, index) => score + (quizAnswers[index] === question.answerIndex ? 1 : 0), 0)
	const answeredCount = quizAnswers.filter(answer => answer !== undefined).length

	useEffect(() => () => recognitionRef.current?.stop(), [])

	function toggleListening() {
		if (listening) {
			recognitionRef.current?.stop()
			setListening(false)
			return
		}

		const speechWindow = window as SpeechWindow
		const Recognition = speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition
		if (!Recognition) {
			setSpeechMessage('Bu brauzer nutqni matnga aylantirishni qo‘llamaydi. Matnni qo‘lda kiriting.')
			return
		}

		const recognition = new Recognition()
		recognition.lang = 'uz-UZ'
		recognition.continuous = true
		recognition.interimResults = false
		recognition.onresult = event => {
			const spoken = Array.from({ length: event.results.length - event.resultIndex }, (_, index) =>
				event.results[event.resultIndex + index][0].transcript,
			).join('')
			if (spoken.trim()) setTranscript(current => `${current}${current && !/\s$/.test(current) ? ' ' : ''}${spoken}`)
		}
		recognition.onerror = event => {
			setListening(false)
			setSpeechMessage(event.error === 'not-allowed'
				? 'Mikrofonga ruxsat berilmadi. Brauzer sozlamalaridan ruxsat bering yoki matnni qo‘lda yozing.'
				: 'Ovoz aniqlanmadi. Qayta urinib ko‘ring yoki matnni qo‘lda kiriting.')
		}
		recognition.onend = () => setListening(false)
		recognitionRef.current = recognition
		setSpeechMessage('Ovoz matnga aylanmoqda. Suhbat tugagach, tugmani yana bosing.')
		try {
			recognition.start()
			setListening(true)
		} catch {
			setSpeechMessage('Mikrofon ishga tushmadi. Sahifani HTTPS yoki localhost orqali ochib, qayta urinib ko‘ring.')
		}
	}

	function extractFields() {
		setError('')
		const extracted = parseStudentTranscript(transcript)
		if (extracted.birth_date) extracted.birth_date = normalizeBirthDate(extracted.birth_date)
		if (extracted.grade) {
			const gradeNumber = extracted.grade.match(/^(\d{1,2})\s*[- ]?sinf$/i)?.[1]
			extracted.grade = gradeNumber ? `${Number(gradeNumber)}-sinf` : (GRADE_OPTIONS.includes(extracted.grade) ? extracted.grade : '')
		}
		if (extracted.district && !KHOREZM_DISTRICTS.includes(extracted.district)) extracted.district = ''
		if (extracted.phone1) extracted.phone1 = formatUzPhone(extracted.phone1)
		if (extracted.phone2) extracted.phone2 = formatUzPhone(extracted.phone2)
		setForm(current => ({ ...current, ...extracted }))
		setStage('review')
	}

	function updatePhone(key: 'phone1' | 'phone2' | 'father_phone' | 'mother_phone', value: string) {
		updateField(key, formatUzPhone(value))
	}

	async function saveTestResult(answers: number[], stopped: boolean) {
		if (!savedStudentId || !testSubject) return
		const answered = answers.filter(answer => answer !== undefined)
		const score = questions.reduce((total, question, index) => total + (answers[index] === question.answerIndex ? 1 : 0), 0)
		setTestSaveStatus('saving')
		try {
			await submitStudentTestResult(savedStudentId, {
				subject: testSubject,
				score,
				total: answered.length,
				reached_level: Math.ceil(answered.length / 10),
			})
			setTestSaveStatus('saved')
		} catch {
			setTestSaveStatus('error')
		}
		if (stopped) setStoppedByThreshold(true)
	}

	function updateField<K extends keyof StudentForm>(key: K, value: StudentForm[K]) {
		setForm(current => ({ ...current, [key]: value }))
	}

	function toggleSubject(subject: string) {
		setForm(current => ({
			...current,
			subjects: current.subjects.includes(subject)
				? current.subjects.filter(item => item !== subject)
				: [...current.subjects, subject],
		}))
	}

	async function saveStudent() {
		setSaving(true)
		setError('')
		try {
			const result = await submitStudentIntake(form)
			setSavedStudentId(result.id)
			setStage('saved')
		} catch {
				setError('Ma’lumotni saqlab bo‘lmadi. Bazaga ulanishni tekshirib, qayta urinib ko‘ring.')
		} finally {
			setSaving(false)
		}
	}

	function startOver() {
		if (isExam) { onExit(); return }
		setForm(EMPTY_FORM)
		setSavedStudentId(null)
		setTranscript('')
		setError('')
		setTestSubject(null)
		setQuestionIndex(0)
		setQuizAnswers([])
		setQuestions([])
		setStoppedByThreshold(false)
		setTestMode('select')
		setStage('record')
	}

	async function startTest() {
		if (!testSubject || loadingTest) return
		setLoadingTest(true)
		setTestError('')
		try {
			const loaded = await getExamTest(testSubject)
			setQuestionIndex(0)
			setQuizAnswers([])
			setStoppedByThreshold(false)
			setQuestions(loaded)
			setTestSaveStatus('idle')
			setTestMode('quiz')
		} catch (cause) {
			setTestError(cause instanceof Error ? cause.message : 'Testni yuklab bo‘lmadi.')
		} finally {
			setLoadingTest(false)
		}
	}

	function continueTest() {
		if (quizAnswers[questionIndex] === undefined) return
		if (questionIndex === questions.length - 1) {
			void saveTestResult(quizAnswers, false)
			setTestMode('result')
			return
		}
		setQuestionIndex(index => index + 1)
	}

	function chooseAnswer(answerIndex: number) {
		const nextAnswers = [...quizAnswers]
		nextAnswers[questionIndex] = answerIndex
		setQuizAnswers(nextAnswers)

		const levelStart = Math.floor(questionIndex / 10) * 10
		const wrongInLevel = questions
			.slice(levelStart, levelStart + 10)
			.reduce((wrong, question, offset) => {
				const answer = nextAnswers[levelStart + offset]
				return wrong + (answer !== undefined && answer !== question.answerIndex ? 1 : 0)
			}, 0)

		if (wrongInLevel >= 3) {
			setStoppedByThreshold(true)
			void saveTestResult(nextAnswers, true)
			setTestMode('result')
		}
	}

	return (
		<div id="qabul-module">
		<main className="intake-shell">
			<section className="workspace">
				<div className="page-content" key={stage}>
					{stage === 'record' && <div className="record-layout">
						<header className="qabul-record-header">
							<div className="qabul-record-brand"><span>Q</span><div><small>TODAY TA’LIM</small><strong>Qabul moduli</strong></div></div>
							<nav className="record-stepper" aria-label="Qabul bosqichlari"><span className="active"><i>01</i> Suhbat</span><b /><span><i>02</i> Anketa</span><b /><span><i>03</i> Imtihonga yuborish</span></nav>
						</header>
						<section className={`record-screen ${listening ? 'is-listening' : ''}`} aria-label="Ovozli suhbat">
							<div className="record-side">
								<div className="record-kicker">YANGI O‘QUVCHI QABULI</div>
								<h1>Suhbatni<br /><em>boshlang.</em></h1>
								<p className="record-instruction">O‘quvchi bilan gaplashing. Suhbatni ovozdan yozing yoki matnni qo‘lda kiriting.</p>
								<div className="record-console">
									<div className="record-console-top"><span className={`record-dot ${listening ? 'live' : ''}`} /><span>{listening ? 'YOZUV KETYAPTI' : 'OVOZ YOZISH'}</span></div>
									<button type="button" className="record-button" onClick={toggleListening} aria-pressed={listening} aria-label={listening ? 'Suhbat yozuvini to‘xtatish' : 'Suhbat yozuvini boshlash'}><span className="record-button-icon">{listening ? <StopIcon /> : <MicIcon />}</span></button>
									<strong>{listening ? 'To‘xtatish' : 'Yozishni boshlash'}</strong>
									<VoiceWave active={listening} />
									<p>{listening ? 'Gap tugagach tugmani yana bosing' : 'Boshlash uchun mikrofonni bosing'}</p>
								</div>
							</div>
							<div className="record-transcript-column">
									<div className="transcript-heading"><div><span>Suhbat matni</span><p>{listening ? 'Nutq tinglanmoqda' : 'Matnni shu yerga kiriting yoki tahrirlang'}</p></div><span className="transcript-count">{transcript.length} belgi</span></div>
								<div className={`transcript-wrap ${listening ? 'is-listening' : ''}`}>
										<textarea id="transcript" aria-label="Suhbat matni" className="transcript-area" value={transcript} onChange={event => setTranscript(event.target.value)} placeholder={'Masalan: Ali 9-sinfda o‘qiydi, ingliz tilini o‘rganmoqchi…'} />
									<div className="transcript-footer"><span>Ism yoki sheva noto‘g‘ri tushsa, matnni shu yerda tuzating.</span><span>{listening ? 'Jonli' : 'Tahrirlash mumkin'}</span></div>
								</div>
								{speechMessage && <p className="speech-message" role="status">{speechMessage}</p>}
								{error && <p className="error-message" role="alert">{error}</p>}
								<div className="record-submit-row"><span>Ovozli yozuv <b>Anketani tezroq to‘ldirish uchun yordamchi vosita</b></span><button className="action-button" type="button" onClick={extractFields} disabled={listening}>Anketani to‘ldirish <ArrowIcon /></button></div>
							</div>
						</section>
					</div>}

					{stage === 'review' && <div className="review-layout">
						{error && <p className="error-message">{error}</p>}
						<section className="content-card review-card">
							<div className="review-intro"><div><span className="card-eyebrow">MA’LUMOTLAR</span><h2>O‘quvchi anketasi</h2><p>Anketadagi barcha maydonlarni to‘ldiring. Testga o‘tishdan oldin ma’lumotlar tekshiriladi.</p></div></div>
							<FormSection number="01" title="Asosiy ma’lumotlar" note="Testni boshlash uchun kerak bo‘ladigan ma’lumotlar">
								<div className="form-grid">
									<Field label="Familiya, ism, sharifi" className="span-2"><Input value={form.full_name} onChange={value => updateField('full_name', value)} placeholder="Masalan, Aliyev Ali Anvar o‘g‘li" autoComplete="name" /></Field>
									<Field label="Asosiy telefon" error={getPhoneError(form.phone1)}><Input type="tel" inputMode="tel" autoComplete="tel" value={form.phone1} onChange={value => updatePhone('phone1', value)} placeholder="+998 00 000 00 00" /></Field>
									<Field label="Sinf"><select className="form-input form-select" value={form.grade} onChange={event => updateField('grade', event.target.value)}><option value="">Sinfni tanlang</option>{GRADE_OPTIONS.map(grade => <option value={grade} key={grade}>{grade}</option>)}</select></Field>
									<Field label="Tug‘ilgan sana"><Input type="date" autoComplete="bday" value={form.birth_date} onChange={value => updateField('birth_date', value)} /></Field>
									<Field label="Telefon 2" error={getPhoneError(form.phone2)}><Input type="tel" inputMode="tel" autoComplete="tel" value={form.phone2} onChange={value => updatePhone('phone2', value)} placeholder="+998 00 000 00 00" /></Field>
								</div>
							</FormSection>
							<div className="form-extra-section">
								<h3 className="form-extra-heading">Manzil ma’lumotlari</h3>
								<div className="form-grid additional-details-body"><Field label="Tuman / shahar"><select className="form-input form-select" value={form.district} onChange={event => updateField('district', event.target.value)}><option value="">Tuman yoki shaharni tanlang</option>{KHOREZM_DISTRICTS.map(district => <option value={district} key={district}>{district}</option>)}</select></Field><Field label="Mahalla"><Input value={form.mahalla} onChange={value => updateField('mahalla', value)} placeholder="Mahalla nomi" /></Field><Field label="Ko‘cha"><Input value={form.street} onChange={value => updateField('street', value)} placeholder="Ko‘cha nomi" autoComplete="street-address" /></Field><Field label="Uy raqami"><Input value={form.house_no} onChange={value => updateField('house_no', value)} placeholder="Uy / xonadon" /></Field></div>
							</div>
							<FormSection number="02" title="O‘qish va fanlar" note="Sinf, o‘qish joyi va kirish testini tanlang">
								<div className="form-grid"><Field label="Maktab yoki o‘qish joyi"><Input value={form.school} onChange={value => updateField('school', value)} placeholder="Masalan, 12-maktab" autoComplete="organization" /></Field><Field label="Ta’lim tili"><div className="choice-row" role="group">{["O'zbek", 'Rus'].map(language => <button aria-pressed={form.medium === language} className={`choice-option ${form.medium === language ? 'selected' : ''}`} key={language} type="button" onClick={() => updateField('medium', language)}>{language}</button>)}</div></Field></div>
								<div className="form-grid mt-5"><Field label="Qiziqtirgan fanlar"><div className="subject-grid" role="group">{SUBJECTS.map(subject => <button aria-pressed={form.subjects.includes(subject)} type="button" key={subject} onClick={() => toggleSubject(subject)} className={`subject-option ${form.subjects.includes(subject) ? 'selected' : ''}`}><span>{subject}</span>{form.subjects.includes(subject) && <CheckIcon />}</button>)}</div></Field></div>
							</FormSection>
							<div className="form-extra-section">
								<h3 className="form-extra-heading">Ota-ona va qo‘shimcha ma’lumotlar</h3>
								<div className="form-grid additional-details-body"><Field label="Otaning ismi"><Input value={form.father_name} onChange={value => updateField('father_name', value)} placeholder="Ism, familiya" autoComplete="name" /></Field><Field label="Otaning kasbi"><Input value={form.father_job} onChange={value => updateField('father_job', value)} placeholder="Kasbi" /></Field><Field label="Ota telefoni" error={getPhoneError(form.father_phone)}><Input type="tel" inputMode="tel" autoComplete="tel" value={form.father_phone} onChange={value => updatePhone('father_phone', value)} placeholder="+998 00 000 00 00" /></Field><Field label="Onaning ismi"><Input value={form.mother_name} onChange={value => updateField('mother_name', value)} placeholder="Ism, familiya" /></Field><Field label="Onaning kasbi"><Input value={form.mother_job} onChange={value => updateField('mother_job', value)} placeholder="Kasbi" /></Field><Field label="Ona telefoni" error={getPhoneError(form.mother_phone)}><Input type="tel" inputMode="tel" autoComplete="tel" value={form.mother_phone} onChange={value => updatePhone('mother_phone', value)} placeholder="+998 00 000 00 00" /></Field><Field label="Biz haqimizda qayerdan eshitdi"><div className="choice-row wrap" role="group">{SOURCES.map(source => <button aria-pressed={form.source === source} className={`choice-option ${form.source === source ? 'selected' : ''}`} key={source} type="button" onClick={() => updateField('source', source)}>{source}</button>)}</div></Field><Field label="O‘qishdan maqsad"><textarea className="form-input goal-input" value={form.goal} onChange={event => updateField('goal', event.target.value)} placeholder="O‘quvchi qanday natijaga erishmoqchi?" /></Field></div>
							</div>
							<div className="consent-row"><label><input type="checkbox" required checked={form.consent} onChange={event => updateField('consent', event.target.checked)} /><span><b>Ma’lumotlarni saqlashga rozilik olindi</b><small>O‘quvchi yoki ota-onasi anketa ma’lumotlarini saqlashga rozilik berdi.</small></span></label></div>
							{missingFields.length > 0 && <p className="required-fields-hint" aria-live="polite">Tasdiqlash uchun yana to‘ldiring: {missingFields.join(', ')}.</p>}
							<div className="review-actions"><button type="button" className="back-button" onClick={() => setStage('record')}><BackIcon /> Suhbatga qaytish</button><button type="button" className="action-button" onClick={saveStudent} disabled={saving || missingFields.length > 0}>{saving ? 'Saqlanmoqda…' : 'Tasdiqlash va saqlash'} <ArrowIcon /></button></div>
						</section>
					</div>}

					{stage === 'saved' && <section className="content-card test-launch-card">
							<span className="card-eyebrow">QABUL SAQLANDI</span>
							<span className="done-emblem"><CheckIcon /></span>
							<h2>{form.full_name} ro‘yxatdan o‘tkazildi</h2>
							<p className="test-lead">O‘quvchi imtihon ro‘yxatiga tushdi. Examiner uni o‘z kabinetidan ochib, testni o‘tkazadi. Natija va daraja shu yerda ko‘rinadi.</p>
							<div className="test-actions"><button type="button" className="back-button" onClick={onExit}><BackIcon /> O‘quvchilar ro‘yxati</button><button type="button" className="action-button" onClick={startOver}>Yana bir o‘quvchi qo‘shish <ArrowIcon /></button></div>
						</section>}

					{stage === 'test' && testMode === 'select' && <section className="content-card test-launch-card">
							<span className="card-eyebrow">IMTIHON • FAN TESTI</span>
							<span className="done-emblem"><CheckIcon /></span>
							<h2>{form.full_name || 'Yangi o‘quvchi'} uchun fan testi</h2>
							<p className="test-lead">Fan tanlang — qisqa kirish testi shu yerning o‘zida boshlanadi. Natija avtomatik saqlanadi.</p>
							<div className="test-subject-picker">{form.subjects.length ? form.subjects.map(subject => <button type="button" className={`test-subject ${testSubject === subject ? 'selected' : ''}`} key={subject} onClick={() => setTestSubject(subject)}><span>{subject}</span>{testSubject === subject && <CheckIcon />}</button>) : <p className="error-message">Anketada fan tanlanmagan. Anketaga qaytib, kamida bitta fan belgilang.</p>}</div>
							{testError && <p className="error-message" role="alert">{testError}</p>}
							<p className="test-length">30 ta savol <span>·</span> 3 bosqich</p>
							<div className="test-actions"><button type="button" className="back-button" onClick={isExam ? onExit : () => setStage('review')}><BackIcon /> {isExam ? 'Ro‘yxatga qaytish' : 'Anketaga qaytish'}</button><button type="button" className="action-button" onClick={() => void startTest()} disabled={!testSubject || loadingTest}>{loadingTest ? 'Yuklanmoqda…' : 'Testni boshlash'} <ArrowIcon /></button></div>
						</section>}

					{stage === 'test' && testMode === 'quiz' && currentQuestion && <section className="quiz-screen" key={`${testSubject}-${questionIndex}`}>
							<div className="quiz-heading"><span>{testSubject} <i>·</i> {['Oson', 'O‘rta', 'Murakkab'][Math.floor(questionIndex / 10)]} daraja</span><span>Savol {questionIndex + 1} <i>/</i> 30</span></div>
							<div className="quiz-levels" aria-label="Test darajalari">{['Oson', 'O‘rta', 'Murakkab'].map((level, index) => <span className={Math.floor(questionIndex / 10) === index ? 'current' : Math.floor(questionIndex / 10) > index ? 'done' : ''} key={level}>{level}<i /></span>)}</div>
							<div className="quiz-progress"><span style={{ width: `${((questionIndex + 1) / 30) * 100}%` }} /></div>
							<h2>{currentQuestion.prompt}</h2>
							<div className="quiz-options" role="group" aria-label="Javob variantlari">{currentQuestion.choices.map((choice, index) => <button className={`quiz-option ${quizAnswers[questionIndex] === index ? 'selected' : ''}`} type="button" key={choice} onClick={() => chooseAnswer(index)}><span className="quiz-option-index">{String.fromCharCode(65 + index)}</span><span>{choice}</span>{quizAnswers[questionIndex] === index && <CheckIcon />}</button>)}</div>
							<div className="quiz-actions"><button type="button" className="back-button" onClick={() => setQuestionIndex(index => Math.max(0, index - 1))} disabled={questionIndex === 0}><BackIcon /> Oldingi savol</button><button type="button" className="action-button" onClick={continueTest} disabled={quizAnswers[questionIndex] === undefined}>{questionIndex % 10 === 9 ? (questionIndex === 29 ? 'Natijani ko‘rish' : 'Keyingi daraja') : 'Keyingi savol'} <ArrowIcon /></button></div>
						</section>}

					{stage === 'test' && testMode === 'result' && <section className="quiz-result">
							<span className="done-emblem"><CheckIcon /></span>
							<span className="card-eyebrow">{testSubject} · KIRISH TESTI</span>
							<h2>{stoppedByThreshold ? 'Daraja yakunlandi' : 'Test yakunlandi'}</h2>
							<p className="quiz-score">{quizScore}<span> / {answeredCount}</span></p>
							<p className="quiz-result-level">{Math.ceil(answeredCount / 10)}-darajagacha yetib keldi</p>
							<p className="test-lead">{stoppedByThreshold ? 'Bu darajada 3 ta yoki undan ko‘p xato bo‘lgani uchun keyingi daraja ochilmadi.' : 'Barcha 30 ta savol yakunlandi. Ajoyib ishtirok!'}</p>
							<p className={`test-save-status ${testSaveStatus === 'error' ? 'has-error' : ''}`} role="status">{testSaveStatus === 'saving' ? 'Natija saqlanmoqda…' : testSaveStatus === 'saved' ? 'Test natijasi saqlandi' : testSaveStatus === 'error' ? 'Natija saqlanmadi. Internetni tekshirib, qayta urinib ko‘ring.' : ''}</p>
							<div className="test-actions"><button type="button" className="back-button" onClick={() => { setTestSubject(null); setTestMode('select') }}><BackIcon /> Boshqa fan</button><button type="button" className="action-button" onClick={startOver}>{isExam ? 'Imtihon ro‘yxatiga qaytish' : 'Yana bir o‘quvchi qo‘shish'} <ArrowIcon /></button></div>
							{testSaveStatus === 'error' && <button type="button" className="text-button retry-save" onClick={() => void saveTestResult(quizAnswers, stoppedByThreshold)}>Natijani qayta saqlash</button>}
						</section>}
				</div>
			</section>
		</main>
		</div>
	)
}

function VoiceWave({ active }: { active: boolean }) {
	return <div className={`voice-wave ${active ? 'active' : ''}`} aria-hidden="true">{Array.from({ length: 27 }, (_, i) => <span key={i} />)}</div>
}

const REQUIRED_TEXT_FIELDS: [keyof StudentForm, string][] = [
	['full_name', 'ism-familiya'], ['phone1', 'asosiy telefon'], ['phone2', 'ikkinchi telefon'], ['birth_date', 'tug‘ilgan sana'],
	['district', 'tuman'], ['mahalla', 'mahalla'], ['street', 'ko‘cha'], ['house_no', 'uy raqami'],
	['school', 'o‘qish joyi'], ['grade', 'sinf'], ['father_name', 'otaning ismi'], ['father_job', 'otaning kasbi'],
	['father_phone', 'ota telefoni'], ['mother_name', 'onaning ismi'], ['mother_job', 'onaning kasbi'], ['mother_phone', 'ona telefoni'],
	['medium', 'ta’lim tili'], ['goal', 'o‘qish maqsadi'], ['source', 'manba'],
]
function getMissingFields(form: StudentForm) {
	const missing = REQUIRED_TEXT_FIELDS.filter(([key]) => !String(form[key] ?? '').trim()).map(([, label]) => label)
	if (!form.subjects.length) missing.push('kamida bitta fan')
	if (form.grade.trim() && !GRADE_OPTIONS.includes(form.grade)) missing.push('sinfni ro‘yxatdan tanlang')
	if (form.district.trim() && !KHOREZM_DISTRICTS.includes(form.district)) missing.push('tuman yoki shaharni ro‘yxatdan tanlang')
	for (const [key, label] of [
		['phone1', 'asosiy telefon'], ['phone2', 'ikkinchi telefon'], ['father_phone', 'ota telefoni'], ['mother_phone', 'ona telefoni'],
	] as const) {
		if (form[key].trim() && !isValidUzPhone(form[key])) missing.push(`${label} formati`)
	}
	if (!form.consent) missing.push('saqlashga rozilik')
	return missing
}

function getUzbekNationalDigits(value: string) {
	let digits = value.replace(/\D/g, '')
	if ((value.trim().startsWith('+') || digits.length === 12) && digits.startsWith('998')) digits = digits.slice(3)
	else if (digits.length === 10 && digits.startsWith('0')) digits = digits.slice(1)
	return digits
}

function formatUzPhone(value: string) {
	const digits = getUzbekNationalDigits(value)
	if (!digits) return ''
	const parts = [digits.slice(0, 2), digits.slice(2, 5), digits.slice(5, 7), digits.slice(7, 9)].filter(Boolean)
	if (digits.length > 9) parts.push(digits.slice(9))
	return `+998 ${parts.join(' ')}`
}

function isValidUzPhone(value: string) {
	return getUzbekNationalDigits(value).length === 9
}

function getPhoneError(value: string) {
	return value.trim() && !isValidUzPhone(value) ? 'Raqam +998 dan keyin 9 ta raqamdan iborat bo‘lishi kerak.' : ''
}

function normalizeBirthDate(value: string) {
	const dateParts = value.match(/^(\d{2})[./-](\d{2})[./-](\d{4})$/)
	if (dateParts) return `${dateParts[3]}-${dateParts[2]}-${dateParts[1]}`
	return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : ''
}

function FormSection({ number, title, note, children }: { number: string; title: string; note: string; children: React.ReactNode }) {
	return <section className="form-section"><div className="form-section-title"><span>{number}</span><div><h3>{title}</h3><p>{note}</p></div></div><div className="form-section-body">{children}</div></section>
}

function Field({ label, children, className = '', error }: { label: string; children: React.ReactNode; className?: string; error?: string }) {
	const fieldId = `qabul-${label.toLocaleLowerCase().replace(/[^a-z0-9]+/g, '-')}`
	const labelId = `${fieldId}-label`
	const errorId = `${fieldId}-error`
	const content = Children.map(children, child => {
		if (!isValidElement(child)) return child
		const group = child.type === 'div'
		return cloneElement(child as React.ReactElement<Record<string, unknown>>, {
			id: group ? undefined : fieldId,
			'aria-labelledby': labelId,
			'aria-required': true,
			'aria-invalid': Boolean(error),
			'aria-describedby': error ? errorId : undefined,
			required: !group,
			...(group ? { role: 'group' } : {}),
		})
	})
	return <div className={`form-field ${className} ${error ? 'has-error' : ''}`}><span className="field-label" id={labelId}>{label}</span>{content}{error && <small className="field-error" id={errorId}>{error}</small>}</div>
}

function Input({ value, onChange, placeholder, id, type = 'text', inputMode, autoComplete, required = true, 'aria-labelledby': labelledBy, 'aria-invalid': invalid, 'aria-describedby': describedBy }: { value: string; onChange: (value: string) => void; placeholder?: string; id?: string; type?: 'text' | 'tel' | 'date'; inputMode?: 'tel' | 'numeric'; autoComplete?: string; required?: boolean; 'aria-labelledby'?: string; 'aria-invalid'?: boolean; 'aria-describedby'?: string }) {
	return <input id={id} name={id} aria-labelledby={labelledBy} aria-invalid={invalid} aria-describedby={describedBy} type={type} inputMode={inputMode} autoComplete={autoComplete} required={required} className="form-input" value={value} onChange={event => onChange(event.target.value)} placeholder={placeholder} />
}

function ArrowIcon() { return <svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M3.5 10h12m-5-5 5 5-5 5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/></svg> }
function CheckIcon() { return <svg viewBox="0 0 18 18" fill="none" aria-hidden="true"><path d="m3.5 9.2 3.3 3.2 7.7-7.2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/></svg> }
function BackIcon() { return <svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M16 10H4m5 5-5-5 5-5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"/></svg> }
function MicIcon() { return <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="9" y="3" width="6" height="12" rx="3" stroke="currentColor" strokeWidth="1.7"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3m-4 0h8" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"/></svg> }
function StopIcon() { return <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2" stroke="currentColor" strokeWidth="1.8"/></svg> }
