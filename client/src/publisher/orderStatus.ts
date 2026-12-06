import type { Order, OrderStatus, OrderStatusFilter, SortKey } from './types'

/** Bosqichlar tartibi — shu tartib bo'yicha buyurtma oldinga siljiydi. */
export const ORDER_STAGES: readonly OrderStatus[] = [
	'new',
	'preparing',
	'ready',
	'delivering',
	'delivered',
]

export const STATUS_LABEL: Record<OrderStatus, string> = {
	new: 'Yangi',
	preparing: 'Tayyorlanmoqda',
	ready: 'Tayyor',
	delivering: 'Yetkazilmoqda',
	delivered: 'Yetkazib berildi',
}

export const STATUS_FILTER_LABEL: Record<OrderStatusFilter, string> = {
	all: 'Barchasi',
	...STATUS_LABEL,
}

export const NEXT_STATUS: Record<Exclude<OrderStatus, 'delivered'>, OrderStatus> = {
	new: 'preparing',
	preparing: 'ready',
	ready: 'delivering',
	delivering: 'delivered',
}

export const NEXT_ACTION_LABEL: Record<
	Exclude<OrderStatus, 'delivered'>,
	string
> = {
	new: 'Tayyorlashni boshlash',
	preparing: 'Tayyor deb belgilash',
	ready: 'Yetkazishga berish',
	delivering: 'Yetkazildi deb belgilash',
}

/** Jadval qatori uchun qisqa yozuv. */
export const NEXT_SHORT_LABEL: Record<Exclude<OrderStatus, 'delivered'>, string> = {
	new: 'Boshlash',
	preparing: 'Tayyor',
	ready: 'Yetkazishga',
	delivering: 'Yetkazildi',
}

export const SORT_LABEL: Record<SortKey, string> = {
	newest: 'Eng yangi birinchi',
	oldest: 'Eng eski birinchi',
	amount: 'Summa bo‘yicha',
}

const MONTHS_SHORT = [
	'yan',
	'fev',
	'mar',
	'apr',
	'may',
	'iyn',
	'iyl',
	'avg',
	'sen',
	'okt',
	'noy',
	'dek',
]

export function stageIndex(status: OrderStatus): number {
	return ORDER_STAGES.indexOf(status)
}

export function isTerminal(status: OrderStatus): status is 'delivered' {
	return status === 'delivered'
}

export function orderTotal(order: Order): number {
	return order.lines.reduce(
		(sum, line) => sum + line.unitPrice * line.quantity,
		0,
	)
}

export function orderCopies(order: Order): number {
	return order.lines.reduce((sum, line) => sum + line.quantity, 0)
}

/** 3045000 -> "3 045 000" */
export function formatSum(value: number): string {
	return Math.round(value)
		.toString()
		.replace(/\B(?=(\d{3})+(?!\d))/g, ' ')
}

function pad(value: number): string {
	return value.toString().padStart(2, '0')
}

function isSameDay(left: Date, right: Date): boolean {
	return (
		left.getFullYear() === right.getFullYear() &&
		left.getMonth() === right.getMonth() &&
		left.getDate() === right.getDate()
	)
}

/** "Bugun, 09:12" | "Kecha, 17:20" | "28-noy, 14:30" */
export function formatOrderDate(iso: string, now: Date): string {
	const date = new Date(iso)
	const time = `${pad(date.getHours())}:${pad(date.getMinutes())}`

	if (isSameDay(date, now)) return `Bugun, ${time}`

	const yesterday = new Date(now)
	yesterday.setDate(now.getDate() - 1)
	if (isSameDay(date, yesterday)) return `Kecha, ${time}`

	return `${date.getDate()}-${MONTHS_SHORT[date.getMonth()]}, ${time}`
}

export function formatCalendarDate(date: Date): string {
	return `${date.getDate()}-${MONTHS_SHORT[date.getMonth()]}, ${date.getFullYear()}`
}
