import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'

import {
	createPortalBook,
	createPortalPayment,
	deletePortalPayment,
	getPortalBooks,
	getPortalOrders,
	getPortalPayments,
	setPortalOrderStatus,
	updatePortalBook,
	updatePortalPayment,
} from '../services/publisherApi'
import type { Order, OrderStatus } from './types'

export type PublisherBook = {
	id: string
	title: string
	category: string
	price: number
	/** Tannarx (bir nusxa); bo'sh bo'lsa foyda hisoblanmaydi. */
	costPrice?: number
	active: boolean
	cover: string
	coverColor: string
	coverImage?: string
}

export type PublisherPayment = {
	id: string
	branch: string
	date: string
	amount: number
	note: string
	/** To'lov birinchi navbatda yozilgan buyurtma (ixtiyoriy). */
	orderId?: number
}

/**
 * `api` — haqiqiy ma'lumot (`/publisher/*`). `mock` — faqat ko'rish uchun
 * (`publisher-preview.html`): namunaviy ma'lumot, o'zgarishlar xotirada.
 */

type PublisherData = {
	orders: Order[]
	books: PublisherBook[]
	payments: PublisherPayment[]
	/** Namunaviy (mock) rejim: sahifalarda "Namuna" belgisi ko'rsatiladi. */
	/** "Hozir" — dashboard va hisobotlar shu vaqtga nisbatan hisoblaydi. */
	now: Date
	loading: boolean
	error: string
	reload: () => Promise<void>
	/** Bosqichni o'zgartiradi (oldinga yoki undo). Muvaffaqiyatli bo'lsa `true`. */
	changeOrderStatus: (number: string, status: OrderStatus) => Promise<boolean>
	saveBook: (book: PublisherBook) => Promise<boolean>
	toggleBook: (bookId: string) => Promise<boolean>
	addPayment: (payment: Omit<PublisherPayment, 'id'>) => Promise<boolean>
	updatePayment: (id: string, patch: Pick<PublisherPayment, 'date' | 'amount' | 'note' | 'orderId'>) => Promise<boolean>
	removePayment: (id: string) => Promise<boolean>
}

const REFRESH_MS = 30_000

const Context = createContext<PublisherData | null>(null)

const messageOf = (cause: unknown, fallback: string) => (cause instanceof Error && cause.message ? cause.message : fallback)

/** "ORD-2026-0142" -> 142 (server buyurtmani id bo'yicha topadi). */
function orderIdOf(order: Order | undefined): number | null {
	if (!order) return null
	if (typeof order.id === 'number') return order.id
	const match = order.number.match(/(\d+)$/)
	return match ? Number(match[1]) : null
}

export function PublisherDataProvider({ children }: { children: ReactNode }) {
	const [rawOrders, setOrders] = useState<Order[]>([])
	const [books, setBooks] = useState<PublisherBook[]>([])
	const [payments, setPayments] = useState<PublisherPayment[]>([])
	const [loading, setLoading] = useState(true)
	const [error, setError] = useState('')
	const busy = useRef(0)
	const orders = rawOrders
	const ordersRef = useRef(orders)
	useEffect(() => {
		ordersRef.current = orders
	}, [orders])

	const reload = useCallback(async () => {
		try {
			const [nextOrders, nextBooks, nextPayments] = await Promise.all([
				getPortalOrders(),
				getPortalBooks(),
				getPortalPayments(),
			])
			setOrders(nextOrders)
			setBooks(nextBooks)
			setPayments(nextPayments)
			setError('')
		} catch (cause) {
			setError(messageOf(cause, 'Ma’lumotlarni yuklab bölmadi.'))
		} finally {
			setLoading(false)
		}
	}, [])

	useEffect(() => {
		void reload()
		// Menejer yangi buyurtma bersa, ro'yxat o'zi yangilanadi (ish jarayoni vaqtida to'xtamaydi).
		const timer = window.setInterval(() => {
			if (document.visibilityState === 'visible' && busy.current === 0) void reload()
		}, REFRESH_MS)
		return () => window.clearInterval(timer)
	}, [reload])

	const changeOrderStatus = useCallback(async (number: string, status: OrderStatus) => {
		const previous = ordersRef.current.find(order => order.number === number)
		if (!previous) return false
		const apply = (patch: Partial<Order>) =>
			setOrders(list => list.map(order => (order.number === number ? { ...order, ...patch } : order)))

		apply({ status }) // darhol ko'rsatamiz, xato bo'lsa qaytaramiz

		const id = orderIdOf(previous)
		if (id === null) {
			apply({ status: previous.status })
			return false
		}
		busy.current += 1
		try {
			const saved = await setPortalOrderStatus(id, status)
			setOrders(list => list.map(order => (order.number === number ? saved : order)))
			setError('')
			return true
		} catch (cause) {
			apply({ status: previous.status })
			setError(messageOf(cause, 'Bosqiçni özgartirib bölmadi.'))
			return false
		} finally {
			busy.current -= 1
		}
	}, [])

	const saveBook = useCallback(async (book: PublisherBook) => {
		busy.current += 1
		try {
			const { id, ...payload } = book
			const saved = id ? await updatePortalBook(id, payload) : await createPortalBook(payload)
			setBooks(list => (id ? list.map(item => (item.id === id ? saved : item)) : [saved, ...list]))
			setError('')
			return true
		} catch (cause) {
			setError(messageOf(cause, 'Kitobni saqlab bölmadi.'))
			return false
		} finally {
			busy.current -= 1
		}
	}, [])

	const toggleBook = useCallback(async (bookId: string) => {
		const book = books.find(item => item.id === bookId)
		return book ? saveBook({ ...book, active: !book.active }) : false
	}, [books, saveBook])

	const addPayment = useCallback(async (payment: Omit<PublisherPayment, 'id'>) => {
		busy.current += 1
		try {
			await createPortalPayment(payment)
			// To'lov buyurtmalarga taqsimlanadi, shuning uchun hammasi qayta yuklanadi.
			const [nextOrders, nextPayments] = await Promise.all([getPortalOrders(), getPortalPayments()])
			setOrders(nextOrders)
			setPayments(nextPayments)
			setError('')
			return true
		} catch (cause) {
			setError(messageOf(cause, 'Tölovni saqlab bölmadi.'))
			return false
		} finally {
			busy.current -= 1
		}
	}, [])

	const updatePayment = useCallback(async (id: string, patch: Pick<PublisherPayment, 'date' | 'amount' | 'note' | 'orderId'>) => {
		busy.current += 1
		try {
			await updatePortalPayment(id, patch)
			const [nextOrders, nextPayments] = await Promise.all([getPortalOrders(), getPortalPayments()])
			setOrders(nextOrders)
			setPayments(nextPayments)
			setError('')
			return true
		} catch (cause) {
			setError(messageOf(cause, 'Tölovni özgartirib bölmadi.'))
			return false
		} finally {
			busy.current -= 1
		}
	}, [])

	const removePayment = useCallback(async (id: string) => {
		busy.current += 1
		try {
			await deletePortalPayment(id)
			const [nextOrders, nextPayments] = await Promise.all([getPortalOrders(), getPortalPayments()])
			setOrders(nextOrders)
			setPayments(nextPayments)
			setError('')
			return true
		} catch (cause) {
			setError(messageOf(cause, 'Tölovni öçirib bölmadi.'))
			return false
		} finally {
			busy.current -= 1
		}
	}, [])

	const value = useMemo<PublisherData>(() => ({
		orders,
		books,
		payments,
		now: new Date(),
		loading,
		error,
		reload,
		changeOrderStatus,
		saveBook,
		toggleBook,
		addPayment,
		updatePayment,
		removePayment,
	}), [orders, books, payments, loading, error, reload, changeOrderStatus, saveBook, toggleBook, addPayment, updatePayment, removePayment])

	return <Context.Provider value={value}>{children}</Context.Provider>
}

export function usePublisherData(): PublisherData {
	const value = useContext(Context)
	if (!value) throw new Error('PublisherDataProvider ilova qobiğida bölişi kerak.')
	return value
}
