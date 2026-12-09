import { adminApi } from '../services/adminApi'
import { requestState, shipmentTotal } from './selectors'
import type { ActionResult, BookflowState, Line, LocationId, PrintOrder } from './types'

/**
 * Kitob oqimi — serverdagi `/bookflow` API'si. Qoldiq, so'rov, yuborma va tipografiya
 * buyurtmalari bazada saqlanadi; barcha qoidalar (qoldiq yetarliligi, muddat, ruxsat) serverda tekshiriladi.
 * Har bir amaldan keyin holat serverdan qayta o'qiladi, shuning uchun filial va ombor bir-birini ko'radi.
 */
const EMPTY: BookflowState = {
	version: 1, branches: [], books: [], stock: {}, requests: [], shipments: [], printOrders: [], movements: [], paymentTermDays: 14, seq: 0,
}

let state: BookflowState = EMPTY
const listeners = new Set<() => void>()
const emit = () => listeners.forEach(listener => listener())

export const getBookflowState = () => state
export const subscribeBookflow = (listener: () => void) => {
	listeners.add(listener)
	return () => {
		listeners.delete(listener)
	}
}

/** Holatni serverdan qayta oladi (tarmoq xatosida eski holat qoladi). */
export async function refreshBookflow(): Promise<void> {
	try {
		state = await adminApi<BookflowState>('/bookflow/state')
		emit()
	} catch {
		// tarmoq xatosi — oldingi holat qoladi
	}
}

const OK: ActionResult = { ok: true }
const fail = (error: string): ActionResult => ({ ok: false, error })

/** Serverga amal yuboradi; muvaffaqiyatli bo'lsa holatni yangilaydi. */
async function act(path: string, method: 'POST' | 'PUT', body?: unknown): Promise<ActionResult> {
	try {
		await adminApi(`/bookflow${path}`, { method, ...(body === undefined ? {} : { body: JSON.stringify(body) }) })
		await refreshBookflow()
		return OK
	} catch (cause) {
		return fail(cause instanceof Error ? cause.message : 'Amalni bajarib bo‘lmadi.')
	}
}

const lineBody = (lines: Line[]) => lines.map(line => ({ bookId: line.bookId, quantity: Math.floor(Number(line.quantity)) }))
const cleanQuantity = (lines: Line[]) => lines.filter(line => Number.isFinite(Number(line.quantity)) && Math.floor(Number(line.quantity)) > 0)

export const bookflow = {
	/** Filial: ombor mudiridan kitob so'raydi. */
	createRequest(branchId: string, lines: Line[], note: string): Promise<ActionResult> {
		const cleaned = cleanQuantity(lines)
		if (cleaned.length === 0) return Promise.resolve(fail('Kamida bitta kitob va soni kerak.'))
		return act('/requests', 'POST', { branchId, lines: lineBody(cleaned), note: note.trim() })
	},

	/** Hech narsa yuborilmagan so'rovni bekor qilish. */
	cancelRequest(requestId: string): Promise<ActionResult> {
		return act(`/requests/${requestId}/cancel`, 'POST')
	},

	/** Ombor mudiri: omborda bor kitobni so'rovga yuboradi (tipografiyasiz). */
	shipRequest(requestId: string, lines: Line[], dueDate: string): Promise<ActionResult> {
		if (!/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) return Promise.resolve(fail('To‘lov muddatini kiriting.'))
		const cleaned = cleanQuantity(lines)
		if (cleaned.length === 0) return Promise.resolve(fail('Kamida bitta kitob va soni kerak.'))
		return act(`/requests/${requestId}/ship`, 'POST', { lines: lineBody(cleaned), dueDate })
	},

	/** Ombor mudiri: yetmagan kitoblarni tipografiyaga buyurtma qiladi (so'rovga bog'lanishi mumkin). */
	createPrintOrder(lines: Line[], requestIds: string[], note: string): Promise<ActionResult> {
		const cleaned = cleanQuantity(lines)
		if (cleaned.length === 0) return Promise.resolve(fail('Kamida bitta kitob va soni kerak.'))
		return act('/print-orders', 'POST', { lines: lineBody(cleaned), requestIds: requestIds.map(Number), note: note.trim() })
	},

	/** Tipografiya bosqichini bir qadam siljitadi (nashriyot portali yoki namuna rejimi). */
	advancePrintOrder(orderId: string): Promise<ActionResult> {
		return act(`/print-orders/${orderId}/advance`, 'POST')
	},

	/** Tipografiya yetkazgan kitoblarni omborga qabul qilish. */
	receivePrintOrder(orderId: string): Promise<ActionResult> {
		return act(`/print-orders/${orderId}/receive`, 'POST')
	},

	/** Filial: yuborilgan kitoblarni sanab qabul qiladi. */
	receiveShipment(shipmentId: string): Promise<ActionResult> {
		return act(`/shipments/${shipmentId}/receive`, 'POST')
	},

	/** Ombor mudiri: filial pulni moliyachiga topshirgach "to'landi" belgilaydi. */
	setShipmentPaid(shipmentId: string, paid: boolean): Promise<ActionResult> {
		return act(`/shipments/${shipmentId}/paid`, 'POST', { paid })
	},

	/** Filial: kitobni o'quvchiga berdi (qoldiq kamayadi, yozuv qoladi). */
	handOut(branchId: string, bookId: string, quantity: number, note: string): Promise<ActionResult> {
		const amount = Math.floor(Number(quantity))
		if (!Number.isFinite(amount) || amount <= 0) return Promise.resolve(fail('Sonini kiriting.'))
		return act('/hand-out', 'POST', { branchId, bookId, quantity: amount, note: note.trim() })
	},

	/** Ombor mudiri: inventarizatsiya bo'yicha qoldiqni to'g'rilash. */
	adjustStock(location: LocationId, bookId: string, newQuantity: number, note: string): Promise<ActionResult> {
		const target = Math.floor(Number(newQuantity))
		if (!Number.isFinite(target) || target < 0) return Promise.resolve(fail('Qoldiq manfiy bo‘lishi mumkin emas.'))
		return act('/stock/adjust', 'POST', { locationId: location, bookId, quantity: target, note: note.trim() })
	},

	setPaymentTermDays(days: number): Promise<ActionResult> {
		const value = Math.floor(Number(days))
		if (!Number.isFinite(value) || value < 1 || value > 120) return Promise.resolve(fail('Muddat 1–120 kun oralig‘ida bo‘lsin.'))
		return act('/payment-term', 'PUT', { days: value })
	},
}

export { requestState, shipmentTotal }
export type { PrintOrder }
