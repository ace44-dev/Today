import { useCallback, useEffect, useState } from 'react'
import { getPaymentMethods, type PaymentMethodItem } from '../services/academicApi'

/** Eski to'lovlar va tarmoq xatosida ishlatiladigan nomlar; qolganini server beradi. */
const FALLBACK: Record<string, string> = { cash: 'Naqd', card: 'Karta', transfer: 'O‘tkazma' }

type Listener = (methods: PaymentMethodItem[]) => void
let cache: PaymentMethodItem[] | null = null
let inflight: Promise<PaymentMethodItem[]> | null = null
const listeners = new Set<Listener>()

function load(force = false): Promise<PaymentMethodItem[]> {
	if (cache && !force) return Promise.resolve(cache)
	if (!inflight || force) {
		inflight = getPaymentMethods()
			.then(items => {
				cache = items
				listeners.forEach(listener => listener(items))
				return items
			})
			.finally(() => { inflight = null })
	}
	return inflight
}

/** To'lov usullari ro'yxatini o'zgartirgach (qo'shish, nom, yashirish) hamma ekranlar yangilanishi uchun. */
export function refreshPaymentMethods() {
	return load(true)
}

/**
 * To'lov usullari: `active` — yangi to'lovda tanlash mumkin; `label(key)` — eski to'lovlar uchun ham nom
 * (yashirilgan usul ham nomi bilan ko'rinadi).
 */
export function usePaymentMethods() {
	const [methods, setMethods] = useState<PaymentMethodItem[]>(cache ?? [])
	useEffect(() => {
		listeners.add(setMethods)
		let alive = true
		load().then(items => { if (alive) setMethods(items) }).catch(() => undefined)
		return () => { alive = false; listeners.delete(setMethods) }
	}, [])
	const label = useCallback(
		(key: string) => methods.find(method => method.key === key)?.label ?? FALLBACK[key] ?? key,
		[methods],
	)
	return { methods, active: methods.filter(method => method.active), label }
}
