import { useEffect, useState, useSyncExternalStore } from 'react'

import type { QabulState } from './flowTypes'
import { getQabulState, subscribeQabul } from './qabulStore'

export const useQabul = (): QabulState => useSyncExternalStore(subscribeQabul, getQabulState)

/** Planshet "tirik"ligini aniqlash uchun vaqt: har `ms` da yangilanadi. */
export function useNow(ms = 3000) {
	const [now, setNow] = useState(() => Date.now())
	useEffect(() => {
		const timer = window.setInterval(() => setNow(Date.now()), ms)
		return () => window.clearInterval(timer)
	}, [ms])
	return now
}
