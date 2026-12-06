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
import { redistribute } from './accounting'
import { MOCK_NOW, MOCK_ORDERS } from './mockOrders'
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
export type PublisherDataMode = 'api' | 'mock'

type PublisherData = {
	orders: Order[]
	books: PublisherBook[]
	payments: PublisherPayment[]
	/** Namunaviy (mock) rejim: sahifalarda "Namuna" belgisi ko'rsatiladi. */
	demo: boolean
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

const MOCK_BOOKS: PublisherBook[] = [
	{ id: 'math-7', title: 'Matematika 7-sinf', category: 'Darslik', price: 68000, active: true, cover: 'MATEMATIKA', coverColor: '#315b52' },
	{ id: 'uzbek-5', title: 'Ona tili 5-sinf', category: 'Darslik', price: 54000, active: true, cover: 'ONA TILI', coverColor: '#bd623f' },
	{ id: 'ielts', title: 'IELTS Practice Tests', category: 'Chet tili', price: 145000, active: true, cover: 'IELTS\nPRACTICE', coverColor: '#536b8c' },
	{ id: 'english-file', title: 'English File Elementary', category: 'Chet tili', price: 120000, active: true, cover: 'ENGLISH\nFILE', coverColor: '#b58a40' },
	{ id: 'bio-atlas', title: 'Biologiya atlas', category: 'Atlas', price: 98000, active: true, cover: 'BIOLOGIYA', coverColor: '#59734e' },
	{ id: 'chem-8', title: 'Kimyo 8-sinf', category: 'Darslik', price: 72000, active: true, cover: 'KIMYO', coverColor: '#657997' },
	{ id: 'phys-9', title: 'Fizika 9-sinf', category: 'Darslik', price: 65000, active: true, cover: 'FIZIKA', coverColor: '#8c5e61' },
	{ id: 'rus-6', title: 'Rus tili 6-sinf', category: 'Chet tili', price: 58000, active: true, cover: 'РУССКИЙ\nЯЗЫК', coverColor: '#63848a' },
]

const MOCK_PAYMENTS: PublisherPayment[] = [
	{ id: 'pay-1', branch: 'Roziy', date: '2026-12-01', amount: 250000, note: 'Noyabr hisob-kitobi' },
	{ id: 'pay-2', branch: 'Chilonzor', date: '2026-11-29', amount: 180000, note: 'Qisman to‘lov' },
	{ id: 'pay-3', branch: 'Yunusobod', date: '2026-11-27', amount: 200000, note: 'Buyurtmalar uchun' },
]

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

export function PublisherDataProvider({ children, mode = 'api' }: { children: ReactNode; mode?: PublisherDataMode }) {
	const isMock = mode === 'mock'
	const [rawOrders, setOrders] = useState<Order[]>(isMock ? MOCK_ORDERS : [])
	const [books, setBooks] = useState<PublisherBook[]>(isMock ? MOCK_BOOKS : [])
	const [payments, setPayments] = useState<PublisherPayment[]>(isMock ? MOCK_PAYMENTS : [])
	const [loading, setLoading] = useState(!isMock)
	const [error, setError] = useState('')
	const busy = useRef(0)
	// Mock rejimda to'langan summa to'lovlar jurnalidan hisoblanadi; API rejimda server beradi.
	const orders = useMemo(() => (isMock ? redistribute(rawOrders, payments) : rawOrders), [isMock, rawOrders, payments])
	const ordersRef = useRef(orders)
	useEffect(() => {
		ordersRef.current = orders
	}, [orders])

	const reload = useCallback(async () => {
		if (isMock) return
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
			setError(messageOf(cause, 'Ma’lumotlarni yuklab bo‘lmadi.'))
		} finally {
			setLoading(false)
		}
	}, [isMock])

	useEffect(() => {
		void reload()
		if (isMock) return
		// Menejer yangi buyurtma bersa, ro'yxat o'zi yangilanadi (ish jarayoni vaqtida to'xtamaydi).
		const timer = window.setInterval(() => {
			if (document.visibilityState === 'visible' && busy.current === 0) void reload()
		}, REFRESH_MS)
		return () => window.clearInterval(timer)
	}, [reload, isMock])

	const changeOrderStatus = useCallback(async (number: string, status: OrderStatus) => {
		const previous = ordersRef.current.find(order => order.number === number)
		if (!previous) return false
		const apply = (patch: Partial<Order>) =>
			setOrders(list => list.map(order => (order.number === number ? { ...order, ...patch } : order)))

		apply({ status }) // darhol ko'rsatamiz, xato bo'lsa qaytaramiz
		if (isMock) return true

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
			setError(messageOf(cause, 'Bosqichni o‘zgartirib bo‘lmadi.'))
			return false
		} finally {
			busy.current -= 1
		}
	}, [isMock])

	const saveBook = useCallback(async (book: PublisherBook) => {
		if (isMock) {
			const saved = { ...book, id: book.id || `book-${Date.now()}` }
			setBooks(list => (book.id ? list.map(item => (item.id === book.id ? saved : item)) : [saved, ...list]))
			return true
		}
		busy.current += 1
		try {
			const { id, ...payload } = book
			const saved = id ? await updatePortalBook(id, payload) : await createPortalBook(payload)
			setBooks(list => (id ? list.map(item => (item.id === id ? saved : item)) : [saved, ...list]))
			setError('')
			return true
		} catch (cause) {
			setError(messageOf(cause, 'Kitobni saqlab bo‘lmadi.'))
			return false
		} finally {
			busy.current -= 1
		}
	}, [isMock])

	const toggleBook = useCallback(async (bookId: string) => {
		const book = books.find(item => item.id === bookId)
		return book ? saveBook({ ...book, active: !book.active }) : false
	}, [books, saveBook])

	const addPayment = useCallback(async (payment: Omit<PublisherPayment, 'id'>) => {
		if (isMock) {
			setPayments(list => [{ ...payment, id: `pay-${Date.now()}` }, ...list])
			return true
		}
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
			setError(messageOf(cause, 'To‘lovni saqlab bo‘lmadi.'))
			return false
		} finally {
			busy.current -= 1
		}
	}, [isMock])

	const updatePayment = useCallback(async (id: string, patch: Pick<PublisherPayment, 'date' | 'amount' | 'note' | 'orderId'>) => {
		if (isMock) {
			setPayments(list => list.map(item => (item.id === id ? { ...item, ...patch } : item)))
			return true
		}
		busy.current += 1
		try {
			await updatePortalPayment(id, patch)
			const [nextOrders, nextPayments] = await Promise.all([getPortalOrders(), getPortalPayments()])
			setOrders(nextOrders)
			setPayments(nextPayments)
			setError('')
			return true
		} catch (cause) {
			setError(messageOf(cause, 'To‘lovni o‘zgartirib bo‘lmadi.'))
			return false
		} finally {
			busy.current -= 1
		}
	}, [isMock])

	const removePayment = useCallback(async (id: string) => {
		if (isMock) {
			setPayments(list => list.filter(item => item.id !== id))
			return true
		}
		busy.current += 1
		try {
			await deletePortalPayment(id)
			const [nextOrders, nextPayments] = await Promise.all([getPortalOrders(), getPortalPayments()])
			setOrders(nextOrders)
			setPayments(nextPayments)
			setError('')
			return true
		} catch (cause) {
			setError(messageOf(cause, 'To‘lovni o‘chirib bo‘lmadi.'))
			return false
		} finally {
			busy.current -= 1
		}
	}, [isMock])

	const value = useMemo<PublisherData>(() => ({
		orders,
		books,
		payments,
		demo: isMock,
		now: isMock ? MOCK_NOW : new Date(),
		loading,
		error,
		reload,
		changeOrderStatus,
		saveBook,
		toggleBook,
		addPayment,
		updatePayment,
		removePayment,
	}), [orders, books, payments, isMock, loading, error, reload, changeOrderStatus, saveBook, toggleBook, addPayment, updatePayment, removePayment])

	return <Context.Provider value={value}>{children}</Context.Provider>
}

export function usePublisherData(): PublisherData {
	const value = useContext(Context)
	if (!value) throw new Error('PublisherDataProvider ilova qobig‘ida bo‘lishi kerak.')
	return value
}
