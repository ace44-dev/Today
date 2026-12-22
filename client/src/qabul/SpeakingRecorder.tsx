import { useCallback, useEffect, useRef, useState } from 'react'
import { CircleAlert, CircleCheck, LoaderCircle, Mic, Play, RotateCcw, Square } from 'lucide-react'

import { assetUrl } from '../services/siteApi'
import { uploadSpeakingRecording } from '../services/examEventsApi'

const MAX_SECONDS = 180
const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`

type Phase = 'idle' | 'recording' | 'uploading' | 'done'

/** Brauzer qo'llaydigan birinchi audio formatni tanlaydi (Chrome/Firefox: webm/ogg, Safari: mp4). */
function pickMime(): string | undefined {
	if (typeof MediaRecorder === 'undefined') return undefined
	return ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4'].find(type => MediaRecorder.isTypeSupported(type))
}

/**
 * Speaking savoli: AI ovozi savolni o'qiydi, o'quvchi javobini mikrofonga gapirib yozadi.
 * Mikrofon faqat HTTPS (yoki localhost) da ishlaydi. Yozuv to'xtatilishi bilan serverga yuboriladi.
 */
export default function SpeakingRecorder({ sittingId, questionId, audioUrl, recorded, onChange, upload: send }: {
	sittingId: number
	/** Xodim imtihoni: yozuvni boshqa joyga yuborish. Berilmasa o'quvchi imtihoni uchun. */
	upload?: (questionId: number, audio: Blob, durationSec: number) => Promise<unknown>
	questionId: number
	audioUrl?: string | null
	recorded: boolean
	/** `busy` — yozilayotgan yoki yuklanayotgan paytda topshirishni to'xtatib turish uchun. */
	onChange: (state: { recorded: boolean; busy: boolean }) => void
}) {
	const [phase, setPhase] = useState<Phase>(recorded ? 'done' : 'idle')
	const [seconds, setSeconds] = useState(0)
	const [error, setError] = useState('')
	const recorderRef = useRef<MediaRecorder | null>(null)
	const streamRef = useRef<MediaStream | null>(null)
	const chunksRef = useRef<Blob[]>([])
	const startedRef = useRef(0)
	const timerRef = useRef<number | null>(null)

	const report = useCallback((next: Phase) => {
		setPhase(next)
		onChange({ recorded: next === 'done', busy: next === 'recording' || next === 'uploading' })
	}, [onChange])

	const release = useCallback(() => {
		if (timerRef.current !== null) window.clearInterval(timerRef.current)
		timerRef.current = null
		streamRef.current?.getTracks().forEach(track => track.stop())
		streamRef.current = null
	}, [])
	useEffect(() => release, [release])

	const upload = useCallback(async (blob: Blob, duration: number) => {
		report('uploading')
		try {
			await (send ? send(questionId, blob, duration) : uploadSpeakingRecording(sittingId, questionId, blob, duration))
			report('done')
		} catch (cause) {
			setError(cause instanceof Error ? cause.message : 'Yozuvni yuborib bölmadi. Qayta yozing.')
			report('idle')
		}
	}, [sittingId, questionId, report, send])

	const stop = useCallback(() => {
		const recorder = recorderRef.current
		if (recorder && recorder.state !== 'inactive') recorder.stop()
	}, [])

	const start = async () => {
		setError('')
		if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
			setError('Bu qurilmada mikrofon işlamaydi (xavfsiz HTTPS ulaniş kerak). Examinerga murojaat qiling.')
			return
		}
		try {
			const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
			streamRef.current = stream
			const mimeType = pickMime()
			const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined)
			chunksRef.current = []
			recorder.ondataavailable = event => { if (event.data.size > 0) chunksRef.current.push(event.data) }
			recorder.onstop = () => {
				const duration = Math.max(1, Math.round((Date.now() - startedRef.current) / 1000))
				release()
				const blob = new Blob(chunksRef.current, { type: recorder.mimeType || mimeType || 'audio/webm' })
				if (blob.size < 1000) { setError('Ovoz yozilmadi. Mikrofonni tekşirib, qayta yozing.'); report('idle'); return }
				void upload(blob, duration)
			}
			recorderRef.current = recorder
			startedRef.current = Date.now()
			setSeconds(0)
			recorder.start(1000)
			report('recording')
			timerRef.current = window.setInterval(() => {
				const elapsed = Math.round((Date.now() - startedRef.current) / 1000)
				setSeconds(elapsed)
				if (elapsed >= MAX_SECONDS) stop()
			}, 500)
		} catch {
			release()
			setError('Mikrofonga ruxsat berilmadi. Brauzer söraganda «Ruxsat beriş» ni bosing.')
		}
	}

	return (
		<div className="speaking-box">
			{audioUrl ? (
				<div className="speaking-listen">
					<audio src={assetUrl(audioUrl)} controls preload="auto" aria-label="Savolni eşiting" />
					<small><Play size={14} /> Savolni eşiting, keyin javob bering</small>
				</div>
			) : <small className="speaking-note">Savol audiosi tayyor emas: matnni öqib, javob bering.</small>}

			<div className="speaking-controls">
				{phase === 'recording' ? (
					<button type="button" className="speaking-stop" onClick={stop}><Square size={18} /> Töxtatiş · {clock(seconds)} / {clock(MAX_SECONDS)}</button>
				) : phase === 'uploading' ? (
					<span className="speaking-status"><LoaderCircle size={18} className="is-spinning" /> Yuborilmoqda…</span>
				) : phase === 'done' ? (
					<>
						<span className="speaking-status is-done"><CircleCheck size={18} /> Javob yozildi</span>
						<button type="button" className="speaking-again" onClick={() => void start()}><RotateCcw size={16} /> Qayta yoziş</button>
					</>
				) : (
					<button type="button" className="speaking-start" onClick={() => void start()}><Mic size={18} /> Javob berişni boşlaş</button>
				)}
			</div>
			{error && <p className="exam-run-error" role="alert"><CircleAlert size={16} />{error}</p>}
		</div>
	)
}
