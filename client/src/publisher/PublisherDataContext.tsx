import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'

import { createPortalBook, getPortalBooks, updatePortalBook } from '../services/publisherApi'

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

/** Nashriyot portalining umumiy ma'lumoti: kitoblar katalogi (buyurtma va hisob-kitob kitob oqimi orqali). */
type PublisherData = {
	books: PublisherBook[]
	loading: boolean
	error: string
	reload: () => Promise<void>
	saveBook: (book: PublisherBook) => Promise<boolean>
	toggleBook: (bookId: string) => Promise<boolean>
}

const REFRESH_MS = 30_000

const Context = createContext<PublisherData | null>(null)

const messageOf = (cause: unknown, fallback: string) => (cause instanceof Error && cause.message ? cause.message : fallback)

export function PublisherDataProvider({ children }: { children: ReactNode }) {
	const [books, setBooks] = useState<PublisherBook[]>([])
	const [loading, setLoading] = useState(true)
	const [error, setError] = useState('')
	const busy = useRef(0)

	const reload = useCallback(async () => {
		try {
			setBooks(await getPortalBooks())
			setError('')
		} catch (cause) {
			setError(messageOf(cause, 'Ma’lumotlarni yuklab bölmadi.'))
		} finally {
			setLoading(false)
		}
	}, [])

	useEffect(() => {
		void reload()
		const timer = window.setInterval(() => {
			if (document.visibilityState === 'visible' && busy.current === 0) void reload()
		}, REFRESH_MS)
		return () => window.clearInterval(timer)
	}, [reload])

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

	const value = useMemo<PublisherData>(() => ({ books, loading, error, reload, saveBook, toggleBook }), [books, loading, error, reload, saveBook, toggleBook])

	return <Context.Provider value={value}>{children}</Context.Provider>
}

export function usePublisherData(): PublisherData {
	const value = useContext(Context)
	if (!value) throw new Error('PublisherDataProvider ilova qobiğida bölişi kerak.')
	return value
}
