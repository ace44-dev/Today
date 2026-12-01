import { createContext, useContext, useEffect, useMemo, useState, type Dispatch, type ReactNode, type SetStateAction } from 'react'

import { MOCK_ORDERS } from './mockOrders'
import type { Order } from './types'

export type PublisherBook = {
	id: string
	title: string
	category: string
	price: number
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
}

type PublisherData = {
	orders: Order[]
	setOrders: Dispatch<SetStateAction<Order[]>>
	books: PublisherBook[]
	setBooks: Dispatch<SetStateAction<PublisherBook[]>>
	payments: PublisherPayment[]
	addPayment: (payment: Omit<PublisherPayment, 'id'>) => void
}

const BOOKS: PublisherBook[] = [
	{ id: 'math-7', title: 'Matematika 7-sinf', category: 'Darslik', price: 68000, active: true, cover: 'MATEMATIKA', coverColor: '#315b52' },
	{ id: 'uzbek-5', title: 'Ona tili 5-sinf', category: 'Darslik', price: 54000, active: true, cover: 'ONA TILI', coverColor: '#bd623f' },
	{ id: 'ielts', title: 'IELTS Practice Tests', category: 'Chet tili', price: 145000, active: true, cover: 'IELTS\nPRACTICE', coverColor: '#536b8c' },
	{ id: 'english-file', title: 'English File Elementary', category: 'Chet tili', price: 120000, active: true, cover: 'ENGLISH\nFILE', coverColor: '#b58a40' },
	{ id: 'bio-atlas', title: 'Biologiya atlas', category: 'Atlas', price: 98000, active: true, cover: 'BIOLOGIYA', coverColor: '#59734e' },
	{ id: 'chem-8', title: 'Kimyo 8-sinf', category: 'Darslik', price: 72000, active: true, cover: 'KIMYO', coverColor: '#657997' },
	{ id: 'phys-9', title: 'Fizika 9-sinf', category: 'Darslik', price: 65000, active: true, cover: 'FIZIKA', coverColor: '#8c5e61' },
	{ id: 'rus-6', title: 'Rus tili 6-sinf', category: 'Chet tili', price: 58000, active: true, cover: 'РУССКИЙ\nЯЗЫК', coverColor: '#63848a' },
]

const PAYMENTS: PublisherPayment[] = [
	{ id: 'pay-1', branch: 'Roziy', date: '2026-12-01', amount: 250000, note: 'Noyabr hisob-kitobi' },
	{ id: 'pay-2', branch: 'Chilonzor', date: '2026-11-29', amount: 180000, note: 'Qisman to‘lov' },
	{ id: 'pay-3', branch: 'Yunusobod', date: '2026-11-27', amount: 200000, note: 'Buyurtmalar uchun' },
]

const Context = createContext<PublisherData | null>(null)

function readStored<T>(key: string, fallback: T): T {
	try {
		const raw = localStorage.getItem(key)
		return raw ? JSON.parse(raw) as T : fallback
	} catch {
		return fallback
	}
}

export function PublisherDataProvider({ children }: { children: ReactNode }) {
	const [orders, setOrders] = useState<Order[]>(() => readStored('today.publisher.orders.v1', MOCK_ORDERS))
	const [books, setBooks] = useState<PublisherBook[]>(() => readStored('today.publisher.books.v1', BOOKS))
	const [payments, setPayments] = useState<PublisherPayment[]>(() => readStored('today.publisher.payments.v1', PAYMENTS))

	useEffect(() => localStorage.setItem('today.publisher.orders.v1', JSON.stringify(orders)), [orders])
	useEffect(() => localStorage.setItem('today.publisher.books.v1', JSON.stringify(books)), [books])
	useEffect(() => localStorage.setItem('today.publisher.payments.v1', JSON.stringify(payments)), [payments])

	const value = useMemo<PublisherData>(() => ({
		orders,
		setOrders,
		books,
		setBooks,
		payments,
		addPayment: payment => setPayments(current => [{ ...payment, id: `pay-${Date.now()}` }, ...current]),
	}), [orders, books, payments])

	return <Context.Provider value={value}>{children}</Context.Provider>
}

export function usePublisherData(): PublisherData {
	const value = useContext(Context)
	if (!value) throw new Error('PublisherDataProvider ilova qobig‘ida bo‘lishi kerak.')
	return value
}

export const PUBLISHER_BOOKS = BOOKS
