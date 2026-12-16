import { useCallback, useEffect, useRef, useState } from 'react'

import { MAX_VIOLATIONS, reportViolation } from '../services/examEventsApi'

type Answers = Record<string, number | string>

const supportsFullscreen = () => typeof document !== 'undefined' && typeof document.documentElement.requestFullscreen === 'function'
const inFullscreen = () => Boolean(document.fullscreenElement)

/**
 * Imtihon vaqtida o'quvchi oynadan chiqmasligini nazorat qiladi: to'liq ekran majburiy, undan chiqish yoki boshqa
 * oynaga o'tish ogohlantirish bo'ladi. `MAX_VIOLATIONS`-ogohlantirishda server o'quvchini chiqaradi va shu paytgacha
 * yozgan javoblarini topshiradi. To'liq ekran qo'llanmaydigan qurilmada (masalan iPhone) faqat boshqa oynaga
 * o'tish sanaladi.
 */
export function useExamLock({ enabled, sittingId, getAnswers, onKicked }: {
	enabled: boolean
	sittingId: number
	getAnswers: () => Answers
	onKicked: () => void
}) {
	const supported = supportsFullscreen()
	const [fullscreen, setFullscreen] = useState(() => (typeof document === 'undefined' ? false : inFullscreen()))
	const [violations, setViolations] = useState(0)
	/** Ogohlantirish oynasi ochiq (o'quvchi "Davom etish" bosmaguncha test yopiq turadi). */
	const [warning, setWarning] = useState(false)
	const [kicked, setKicked] = useState(false)
	const armedRef = useRef(false)
	const lastRef = useRef(0)
	const answersRef = useRef(getAnswers)
	const kickedRef = useRef(onKicked)
	useEffect(() => { answersRef.current = getAnswers; kickedRef.current = onKicked })

	const enter = useCallback(() => {
		if (!supported) { armedRef.current = true; setWarning(false); return }
		document.documentElement.requestFullscreen({ navigationUI: 'hide' }).then(
			() => { armedRef.current = true; setFullscreen(true); setWarning(false) },
			() => undefined,
		)
	}, [supported])

	const violate = useCallback(() => {
		const now = Date.now()
		// Bitta harakat bir necha hodisa beradi (ekrandan chiqish + oyna fokusi): bir martagina sanaladi.
		if (!armedRef.current || now - lastRef.current < 2500) return
		lastRef.current = now
		setWarning(true)
		reportViolation(sittingId, answersRef.current()).then(
			result => {
				setViolations(result.violations)
				if (result.kicked) { setKicked(true); setWarning(false); kickedRef.current() }
			},
			() => setViolations(count => Math.min(count + 1, MAX_VIOLATIONS - 1)),
		)
	}, [sittingId])

	useEffect(() => {
		if (!enabled) return undefined
		// "Boshlash" bosilganda to'liq ekran runner ochilishidan oldin yoqilgan bo'lishi mumkin: shu zahoti qo'riqlanadi.
		if (!supported || inFullscreen()) armedRef.current = true
		setFullscreen(inFullscreen())
		const onFullscreen = () => {
			const active = inFullscreen()
			setFullscreen(active)
			if (active) armedRef.current = true
			else violate()
		}
		const onVisibility = () => { if (document.hidden) violate() }
		const onBlur = () => window.setTimeout(() => { if (!document.hasFocus() && !document.hidden) violate() }, 400)
		const stop = (event: Event) => event.preventDefault()
		const onUnload = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = '' }
		document.addEventListener('fullscreenchange', onFullscreen)
		document.addEventListener('visibilitychange', onVisibility)
		window.addEventListener('blur', onBlur)
		window.addEventListener('beforeunload', onUnload)
		for (const name of ['contextmenu', 'copy', 'cut', 'paste', 'dragstart']) document.addEventListener(name, stop)
		return () => {
			document.removeEventListener('fullscreenchange', onFullscreen)
			document.removeEventListener('visibilitychange', onVisibility)
			window.removeEventListener('blur', onBlur)
			window.removeEventListener('beforeunload', onUnload)
			for (const name of ['contextmenu', 'copy', 'cut', 'paste', 'dragstart']) document.removeEventListener(name, stop)
			if (inFullscreen()) void document.exitFullscreen().catch(() => undefined)
		}
	}, [enabled, supported, violate])

	return {
		/** To'liq ekran hali yoqilmagan yoki undan chiqilgan: test yopiq. */
		needsFullscreen: enabled && supported && !fullscreen && !kicked,
		warning: enabled && warning && !kicked,
		violations,
		remaining: Math.max(0, MAX_VIOLATIONS - violations),
		kicked,
		enter,
	}
}
