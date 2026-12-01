import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { usePublisherData } from './PublisherDataContext'

import {
	NEXT_STATUS,
	STATUS_LABEL,
	isTerminal,
	orderCopies,
	orderTotal,
} from './orderStatus'
import type {
	Order,
	OrderStatus,
	OrderStatusFilter,
	SortKey,
} from './types'

interface ToastState {
	message: string
	undo: () => void
}

const TOAST_DURATION = 7000

function matchesQuery(order: Order, query: string): boolean {
	if (!query) return true
	return (
		order.number.toLowerCase().includes(query) ||
		order.studentName.toLowerCase().includes(query) ||
		order.branch.toLowerCase().includes(query) ||
		order.lines.some(line => line.title.toLowerCase().includes(query))
	)
}

export function useOrders() {
	const { orders, setOrders } = usePublisherData()
	const [statusFilter, setStatusFilter] = useState<OrderStatusFilter>('all')
	const [query, setQuery] = useState('')
	const [sort, setSort] = useState<SortKey>('newest')
	const [selectedNumber, setSelectedNumber] = useState<string | null>(null)
	const [toast, setToast] = useState<ToastState | null>(null)

	const toastTimer = useRef<number | null>(null)

	const stopToastTimer = useCallback(() => {
		if (toastTimer.current !== null) {
			window.clearTimeout(toastTimer.current)
			toastTimer.current = null
		}
	}, [])

	useEffect(() => stopToastTimer, [stopToastTimer])

	const counts = useMemo(() => {
		const base: Record<OrderStatus, number> = {
			new: 0,
			preparing: 0,
			ready: 0,
			delivering: 0,
			delivered: 0,
		}

		for (const order of orders) base[order.status] += 1

		return { ...base, all: orders.length } as Record<OrderStatusFilter, number>
	}, [orders])

	const totals = useMemo(
		() => ({
			value: orders.reduce((sum, order) => sum + orderTotal(order), 0),
			copies: orders.reduce((sum, order) => sum + orderCopies(order), 0),
		}),
		[orders],
	)

	const visibleOrders = useMemo(() => {
		const normalized = query.trim().toLowerCase()

		return orders
			.filter(
				order =>
					(statusFilter === 'all' || order.status === statusFilter) &&
					matchesQuery(order, normalized),
			)
			.sort((left, right) => {
				if (sort === 'amount') return orderTotal(right) - orderTotal(left)

				const diff =
					new Date(left.createdAt).getTime() -
					new Date(right.createdAt).getTime()

				return sort === 'oldest' ? diff : -diff
			})
	}, [orders, statusFilter, query, sort])

	const selectedOrder = useMemo(
		() => orders.find(order => order.number === selectedNumber) ?? null,
		[orders, selectedNumber],
	)

	const openOrder = useCallback((number: string) => {
		setSelectedNumber(number)
	}, [])

	const closeOrder = useCallback(() => {
		setSelectedNumber(null)
	}, [])

	const changeStatus = useCallback(
		(number: string, status: OrderStatus) => {
			setOrders(list =>
				list.map(order =>
					order.number === number ? { ...order, status } : order,
				),
			)
		},
		[setOrders],
	)

	const advance = useCallback(
		(number: string) => {
			const current = orders.find(order => order.number === number)
			if (!current) return

			const from = current.status
			if (isTerminal(from)) return

			const next = NEXT_STATUS[from]

			changeStatus(number, next)
			stopToastTimer()

			setToast({
				message: `${number} — ${STATUS_LABEL[next]}`,
				undo: () => {
					changeStatus(number, from)
					stopToastTimer()
					setToast(null)
				},
			})

			toastTimer.current = window.setTimeout(() => {
				setToast(null)
				toastTimer.current = null
			}, TOAST_DURATION)
		},
		[orders, changeStatus, stopToastTimer],
	)

	const dismissToast = useCallback(() => {
		stopToastTimer()
		setToast(null)
	}, [stopToastTimer])

	const resetFilters = useCallback(() => {
		setStatusFilter('all')
		setQuery('')
	}, [])

	return {
		orders: visibleOrders,
		allOrders: orders,
		counts,
		totals,
		statusFilter,
		query,
		sort,
		selectedOrder,
		toast,
		setStatusFilter,
		setQuery,
		setSort,
		openOrder,
		closeOrder,
		advance,
		dismissToast,
		resetFilters,
	}
}
