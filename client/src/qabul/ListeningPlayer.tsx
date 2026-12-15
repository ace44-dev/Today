import { useCallback, useEffect, useRef, useState } from 'react'
import { CircleAlert, Headphones, Play } from 'lucide-react'

import { assetUrl } from '../services/siteApi'
import { listeningKey } from './listeningStore'


type Saved = { t: number; done: boolean }

function load(storageKey: string): Saved {
	try {
		const raw = window.localStorage.getItem(storageKey)
		const parsed = raw ? (JSON.parse(raw) as Partial<Saved>) : {}
		return { t: typeof parsed.t === 'number' && parsed.t > 0 ? parsed.t : 0, done: parsed.done === true }
	} catch {
		return { t: 0, done: false }
	}
}

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`

/**
 * Listening audiosi: bir marta eshittiriladi, to'xtatib bo'lmaydi va orqaga qaytarib bo'lmaydi.
 * Joy qurilmada saqlanadi: sahifa yangilansa audio boshidan emas, to'xtagan joyidan davom etadi,
 * tugagan audio qayta boshlanmaydi.
 */
export default function ListeningPlayer({ sittingId, sectionId, src }: { sittingId: number; sectionId: number; src: string }) {
	const storageKey = listeningKey(sittingId, sectionId)
	const audioRef = useRef<HTMLAudioElement>(null)
	const [saved, setSaved] = useState<Saved>(() => load(storageKey))
	const [playing, setPlaying] = useState(false)
	const [position, setPosition] = useState(saved.t)
	const [duration, setDuration] = useState(0)
	const [error, setError] = useState('')
	const lastSave = useRef(0)

	const persist = useCallback((next: Saved) => {
		setSaved(next)
		try { window.localStorage.setItem(storageKey, JSON.stringify(next)) } catch { /* xotira to'lgan bo'lsa ham audio davom etadi */ }
	}, [storageKey])

	// Sahifa yopilsa yoki yangilansa, oxirgi joy saqlanadi.
	useEffect(() => {
		const save = () => {
			const audio = audioRef.current
			if (audio && !audio.ended && audio.currentTime > 0) {
				try { window.localStorage.setItem(storageKey, JSON.stringify({ t: audio.currentTime, done: false })) } catch { /* e'tiborsiz */ }
			}
		}
		window.addEventListener('pagehide', save)
		return () => window.removeEventListener('pagehide', save)
	}, [storageKey])

	async function start() {
		const audio = audioRef.current
		if (!audio) return
		setError('')
		try {
			if (saved.t > 0 && Math.abs(audio.currentTime - saved.t) > 1) audio.currentTime = saved.t
			await audio.play()
			setPlaying(true)
		} catch {
			setError('Audio ochilmadi. Qayta bosing yoki examinerga ayting.')
		}
	}

	const percent = duration > 0 ? Math.min(100, (position / duration) * 100) : 0
	return (
		<div className={`paper-audio${saved.done ? ' is-done' : ''}`} role="group" aria-label="Listening audiosi">
			<audio
				ref={audioRef}
				src={assetUrl(src)}
				preload="auto"
				onLoadedMetadata={event => setDuration(event.currentTarget.duration || 0)}
				onTimeUpdate={event => {
					const t = event.currentTarget.currentTime
					setPosition(t)
					if (t - lastSave.current >= 1) { lastSave.current = t; persist({ t, done: false }) }
				}}
				onEnded={() => { setPlaying(false); persist({ t: 0, done: true }) }}
				onError={() => { setPlaying(false); setError('Audio yuklanmadi. Examinerga ayting.') }}
			/>
			<span className="paper-audio-icon"><Headphones size={22} /></span>
			<div className="paper-audio-body">
				{saved.done ? (
					<strong>Audio tugadi</strong>
				) : playing ? (
					<>
						<strong>Audio eshittirilmoqda…</strong>
						<div className="paper-audio-bar" aria-hidden="true"><i style={{ width: `${percent}%` }} /></div>
						<small>{clock(position)}{duration ? ` / ${clock(duration)}` : ''} · to‘xtatib bo‘lmaydi</small>
					</>
				) : (
					<>
						<strong>{saved.t > 0 ? 'Audio to‘xtagan joydan davom etadi' : 'Audio bir marta eshittiriladi'}</strong>
						<small>{saved.t > 0 ? `${clock(saved.t)} dan davom ettiriladi` : 'Tayyor bo‘lgach boshlang. To‘xtatib va qayta eshitib bo‘lmaydi.'}</small>
					</>
				)}
				{error && <span className="paper-audio-error" role="alert"><CircleAlert size={15} /> {error}</span>}
			</div>
			{!saved.done && !playing && (
				<button type="button" className="paper-audio-start" onClick={() => void start()}><Play size={18} /> {saved.t > 0 ? 'Davom ettirish' : 'Boshlash'}</button>
			)}
		</div>
	)
}
