import { Check, ClipboardList, FileText, Package, PackageCheck, PackageOpen, Printer, Truck, Warehouse, X, type LucideIcon } from 'lucide-react'

import { outstandingLines } from './selectors'
import { ORDER_STAGES } from '../publisher/orderStatus'
import type { BookflowState, BookRequest, PrintOrder, RequestState } from './types'

export type StepState = 'done' | 'active' | 'todo'

export interface StepDef { key: string; label: string; icon: LucideIcon }

export const TRACK_STEPS: StepDef[] = [
	{ key: 'request', label: 'So‘rov yuborildi', icon: ClipboardList },
	{ key: 'print', label: 'Tipografiya', icon: Printer },
	{ key: 'ship', label: 'Ombordan yuborildi', icon: Truck },
	{ key: 'receive', label: 'Filial qabul qildi', icon: PackageCheck },
]

/** So'rovning 4 bosqichi: so'rov → tipografiya → yuborish → qabul. Saqlanmaydi, hisoblanadi. */
export function trackSteps(request: BookRequest, state: BookflowState, status: RequestState): StepState[] {
	if (status === 'cancelled') return ['todo', 'todo', 'todo', 'todo']
	const shipments = state.shipments.filter(item => item.requestId === request.id)
	const prints = state.printOrders.filter(order => request.printOrderIds.includes(order.id))
	const allSent = outstandingLines(request, state.shipments).length === 0

	const print: StepState = status === 'ordered' ? 'active' : prints.length > 0 || shipments.length > 0 ? 'done' : 'todo'
	const ship: StepState = allSent ? 'done' : shipments.length > 0 ? 'active' : 'todo'
	const receive: StepState = status === 'closed' ? 'done' : shipments.some(item => item.receivedAt) ? 'active' : 'todo'
	return ['done', print, ship, receive]
}

export const REQUEST_ICON: Record<RequestState, LucideIcon> = {
	new: FileText,
	ordered: Printer,
	partial: PackageOpen,
	shipped: Truck,
	closed: Check,
	cancelled: X,
}

export const REQUEST_STATUS_TONE: Record<RequestState, 'neutral' | 'info' | 'warn' | 'violet' | 'danger' | 'ok'> = {
	new: 'neutral',
	ordered: 'warn',
	partial: 'violet',
	shipped: 'info',
	closed: 'ok',
	cancelled: 'danger',
}

/** Tipografiya buyurtmasi bosqichlari (nashriyot portali bilan bir xil) + omborga qabul. */
export const PRINT_STEPS: StepDef[] = [
	{ key: 'new', label: 'Buyurtma berildi', icon: FileText },
	{ key: 'preparing', label: 'Tayyorlanmoqda', icon: Printer },
	{ key: 'ready', label: 'Tayyor', icon: Package },
	{ key: 'delivering', label: 'Yetkazilmoqda', icon: Truck },
	{ key: 'received', label: 'Omborga qabul', icon: Warehouse },
]

export function printSteps(order: PrintOrder): StepState[] {
	if (order.receivedAt) return PRINT_STEPS.map(() => 'done')
	const index = ORDER_STAGES.indexOf(order.status)
	// "Yetkazib berildi" = tipografiya tomoni tugadi, ombor qabuli kutilmoqda.
	if (order.status === 'delivered') return PRINT_STEPS.map((_, i) => (i < 4 ? 'done' : 'active'))
	return PRINT_STEPS.map((_, i) => (i < index ? 'done' : i === index ? 'active' : 'todo'))
}

export type PrintMeta = { label: string; tone: 'neutral' | 'info' | 'warn' | 'violet' | 'danger' | 'ok'; icon: LucideIcon }

export function printMeta(order: PrintOrder): PrintMeta {
	if (order.receivedAt) return { label: 'Omborga qabul qilingan', tone: 'ok', icon: Check }
	switch (order.status) {
		case 'new': return { label: 'Yangi', tone: 'neutral', icon: FileText }
		case 'preparing': return { label: 'Tayyorlanmoqda', tone: 'warn', icon: Printer }
		case 'ready': return { label: 'Tayyor', tone: 'violet', icon: Package }
		case 'delivering': return { label: 'Yetkazilmoqda', tone: 'info', icon: Truck }
		default: return { label: 'Qabul kutilmoqda', tone: 'warn', icon: PackageCheck }
	}
}
