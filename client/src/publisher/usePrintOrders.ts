import { useCallback, useEffect, useState } from 'react'

import { adminApi } from '../services/adminApi'
import type { OrderStatus } from './types'

export type PrintOrderLine = { bookId: string; title: string; quantity: number; receivedQuantity?: number | null; unitPrice?: number }
export type PrintOrderRow = {
	id: string
	number: string
	createdAt: string
	status: OrderStatus
	note: string
	receivedAt: string | null
	lines: PrintOrderLine[]
	forBranches: string[]
}

export const printCopies = (order: PrintOrderRow) => order.lines.reduce((sum, line) => sum + line.quantity, 0)
/** Buyurtma summasi: omborga kelgan bo'lsa kelgan son, aks holda buyurtma soni bo'yicha. */
export const printTotal = (order: PrintOrderRow) => order.lines.reduce((sum, line) => sum + (order.receivedAt ? line.receivedQuantity ?? line.quantity : line.quantity) * (line.unitPrice ?? 0), 0)

/** Ombor mudirining tipografiyaga bergan buyurtmalari (nashriyot portali). */
export function usePrintOrders() {
	const [orders, setOrders] = useState<PrintOrderRow[]>([])
	const [loaded, setLoaded] = useState(false)
	const [error, setError] = useState('')

	const load = useCallback(async () => {
		try {
			setOrders(await adminApi<PrintOrderRow[]>('/bookflow/print-orders'))
			setError('')
		} catch (cause) {
			setError(cause instanceof Error ? cause.message : 'Buyurtmalarni yuklab bo‘lmadi.')
		} finally {
			setLoaded(true)
		}
	}, [])

	useEffect(() => {
		void load()
		const timer = window.setInterval(() => void load(), 30_000)
		window.addEventListener('focus', load)
		return () => {
			window.clearInterval(timer)
			window.removeEventListener('focus', load)
		}
	}, [load])

	return { orders, loaded, error, load, setError }
}
