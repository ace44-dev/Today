import { useCallback, useState } from 'react'

import { DEFAULT_TERM_DAYS } from './accounting'

const KEY = 'pp_term_days'

/** To'lov muddati (kun): brauzerda saqlanadi, barcha sahifalarda bir xil. */
export function useTerm() {
	const [term, setTerm] = useState(() => {
		const value = Number(localStorage.getItem(KEY))
		return value >= 1 && value <= 365 ? value : DEFAULT_TERM_DAYS
	})
	const update = useCallback((value: number) => {
		const next = Math.min(Math.max(Math.round(value) || DEFAULT_TERM_DAYS, 1), 365)
		localStorage.setItem(KEY, String(next))
		setTerm(next)
	}, [])
	return [term, update] as const
}
