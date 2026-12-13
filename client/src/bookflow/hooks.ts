import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent as ReactMouseEvent } from 'react'

/** Ochiladigan menyu: tashqariga bosilsa yoki Esc bosilsa yopiladi. */
export function usePopover() {
	const [open, setOpen] = useState(false)
	const ref = useRef<HTMLDivElement>(null)
	// Menyu portal orqali boshqa joyga chiqarilgani uchun u ham "ichida" hisoblanadi.
	const menuRef = useRef<HTMLDivElement>(null)
	useEffect(() => {
		if (!open) return
		const onDown = (event: MouseEvent) => {
			const target = event.target as Node
			if (!ref.current?.contains(target) && !menuRef.current?.contains(target)) setOpen(false)
		}
		const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false) }
		document.addEventListener('mousedown', onDown)
		document.addEventListener('keydown', onKey)
		return () => {
			document.removeEventListener('mousedown', onDown)
			document.removeEventListener('keydown', onKey)
		}
	}, [open])
	return { open, setOpen, ref, menuRef }
}

/** Ochiladigan menyu `fixed` joylashadi: jadval yoki ekran chetida kesilmaydi va scroll qo'shmaydi. */
export function useFloatingMenu(height: number, width: number) {
	const { open, setOpen, ref, menuRef } = usePopover()
	const [place, setPlace] = useState<CSSProperties>({})
	const [host, setHost] = useState<HTMLElement | null>(null)

	useEffect(() => {
		if (!open) return
		const close = () => setOpen(false)
		window.addEventListener('scroll', close, true)
		window.addEventListener('resize', close)
		return () => {
			window.removeEventListener('scroll', close, true)
			window.removeEventListener('resize', close)
		}
	}, [open, setOpen])

	const toggle = useCallback((event: ReactMouseEvent<HTMLElement>) => {
		if (!open) {
			const rect = event.currentTarget.getBoundingClientRect()
			setHost(event.currentTarget.closest<HTMLElement>('.bf-theme') ?? document.body)
			const margin = 8
			// Menyu ichki scroll konteyneri (`.mg-main`) tashqarisiga chiqsa kesiladi: o'ng chegarani shunga ko'ra olamiz.
			const clip = event.currentTarget.closest<HTMLElement>('.mg-main')
			const right = clip ? clip.getBoundingClientRect().left + clip.clientWidth : document.documentElement.clientWidth
			const left = Math.min(Math.max(margin, rect.left), Math.max(margin, right - width - margin))
			const below = window.innerHeight - rect.bottom
			setPlace({ left, ...(below >= height + margin ? { top: rect.bottom + 4 } : { bottom: window.innerHeight - rect.top + 4 }) })
		}
		setOpen(value => !value)
	}, [open, setOpen, height, width])

	return { open, setOpen, ref, menuRef, place, toggle, host }
}

export type SortDir = 'asc' | 'desc'
export interface SortState { key: string; dir: SortDir }

/** Ustun sarlavhasi bo'yicha saralash: 1-bosish o'sish, 2-bosish kamayish, 3-bosish bekor. */
export function useSort<T>(rows: T[], accessors: Record<string, (row: T) => string | number>, initial: SortState | null = null) {
	const [sort, setSort] = useState<SortState | null>(initial)
	const toggle = useCallback((key: string) => setSort(current => {
		if (current?.key !== key) return { key, dir: 'asc' }
		return current.dir === 'asc' ? { key, dir: 'desc' } : null
	}), [])
	const sorted = useMemo(() => {
		const pick = sort ? accessors[sort.key] : undefined
		if (!sort || !pick) return rows
		const factor = sort.dir === 'asc' ? 1 : -1
		return [...rows].sort((a, b) => {
			const x = pick(a)
			const y = pick(b)
			return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'uz')) * factor
		})
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [rows, sort])
	return { sorted, sort, toggle }
}

/** Ustunlar ko'rinishi brauzerda eslab qolinadi. */
export function useStoredSet(key: string, all: string[], initial: string[] = all) {
	const [value, setValue] = useState<string[]>(() => {
		try {
			const raw = localStorage.getItem(key)
			const parsed = raw ? (JSON.parse(raw) as string[]) : null
			return parsed ? parsed.filter(item => all.includes(item)) : initial
		} catch { return initial }
	})
	const update = useCallback((next: string[]) => {
		setValue(next)
		try { localStorage.setItem(key, JSON.stringify(next)) } catch { /* xotira to'la bo'lsa e'tiborsiz */ }
	}, [key])
	return [value, update] as const
}
