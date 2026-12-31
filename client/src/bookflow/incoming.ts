import { useCallback, useEffect, useState } from 'react'

import { adminApi } from '../services/adminApi'
import type { Payment } from './types'

/** Menga (ombor, bosh moliyachi yoki filial moliyachisi) filial bergan kitob pullari. */
export function useIncomingBookPayments() {
	const [items, setItems] = useState<Payment[] | null>(null)
	const [error, setError] = useState('')
	const reload = useCallback(async () => {
		try {
			setItems(await adminApi<Payment[]>('/bookflow/payments/incoming'))
			setError('')
		} catch (cause) {
			setError(cause instanceof Error ? cause.message : 'Yuklab bölmadi.')
		}
	}, [])
	useEffect(() => {
		void reload()
		const timer = window.setInterval(() => { if (document.visibilityState === 'visible') void reload() }, 30_000)
		return () => window.clearInterval(timer)
	}, [reload])
	return { items, error, reload }
}

export async function decideBookPayment(id: string, accept: boolean, note = ''): Promise<string | null> {
	try {
		await adminApi(`/bookflow/payments/${id}/decide`, { method: 'POST', body: JSON.stringify({ accept, note: note.trim() }) })
		return null
	} catch (cause) {
		return cause instanceof Error ? cause.message : 'Amal bajarilmadi.'
	}
}

/** Pulni kim oldi: "Ombor", "Moliyaçi: Ism", "Bosh moliyaçi: Ism". */
export function receiverLabel(item: Pick<Payment, 'receiverKind' | 'receiverName'>): string {
	if (!item.receiverKind || item.receiverKind === 'warehouse') return 'Ombor'
	const role = item.receiverKind === 'chief_accountant' ? 'Bosh moliyaçi' : 'Moliyaçi'
	return item.receiverName ? `${role}: ${item.receiverName}` : role
}

export const PAY_STATUS_LABEL = { pending: 'Tasdiq kutilmoqda', confirmed: 'Oldim deyildi', rejected: 'Olmadim deyildi' } as const
