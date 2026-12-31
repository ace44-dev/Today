import { useCallback, useEffect, useState } from 'react'

import { adminApi } from '../services/adminApi'
import type { ActionResult, SupplierLedgerData } from './types'

/** Ombor ↔ nashriyot hisobi: bir xil ma'lumot ombor (yozadi) va nashriyot (faqat ko'radi) uchun. */
export function useSupplier() {
	const [data, setData] = useState<SupplierLedgerData | null>(null)
	const [error, setError] = useState('')

	const reload = useCallback(async () => {
		try {
			setData(await adminApi<SupplierLedgerData>('/bookflow/supplier'))
			setError('')
		} catch (cause) {
			setError(cause instanceof Error ? cause.message : 'Hisobni yuklab bölmadi.')
		}
	}, [])

	useEffect(() => {
		void reload()
		const timer = window.setInterval(() => { if (document.visibilityState === 'visible') void reload() }, 30_000)
		window.addEventListener('focus', reload)
		return () => {
			window.clearInterval(timer)
			window.removeEventListener('focus', reload)
		}
	}, [reload])

	return { data, error, reload }
}

const run = (call: () => Promise<unknown>): Promise<ActionResult> =>
	call().then((): ActionResult => ({ ok: true }), (cause: unknown): ActionResult => ({ ok: false, error: cause instanceof Error ? cause.message : 'Amal bajarilmadi.' }))

export const supplierActions = {
	pay: (amount: number, paidOn: string, note: string) => run(() => adminApi('/bookflow/supplier/payments', { method: 'POST', body: JSON.stringify({ amount, paidOn, note: note.trim() }) })),
	decide: (id: string, accept: boolean, note = '') => run(() => adminApi(`/bookflow/supplier/payments/${id}/decide`, { method: 'POST', body: JSON.stringify({ accept, note: note.trim() }) })),
	void: (id: string) => run(() => adminApi(`/bookflow/supplier/payments/${id}/void`, { method: 'POST' })),
}
