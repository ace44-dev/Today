import { useCallback, useContext, useSyncExternalStore } from 'react'

import { BookflowContext } from './context'
import { bookflow, getBookflowState, subscribeBookflow } from './store'
import type { ActionResult, BookflowState } from './types'

export function useBookflow() {
	const shared = useContext(BookflowContext)
	if (!shared) throw new Error('BookflowProvider ilova qobig‘ida bo‘lishi kerak.')
	const state: BookflowState = useSyncExternalStore(subscribeBookflow, getBookflowState)
	const { toast } = shared

	/** Amal natijasini xabar sifatida ko'rsatadi; muvaffaqiyatli bo'lsa `true`. */
	const report = useCallback(async (pending: ActionResult | Promise<ActionResult>, success: string): Promise<boolean> => {
		const result = await pending
		toast(result.ok ? success : result.error, !result.ok)
		return result.ok
	}, [toast])

	return { ...shared, state, actions: bookflow, report }
}
