import { adminApi } from '../services/adminApi'
import { requestState, shipmentTotal } from './selectors'
import type { ActionResult, BookflowState, Line, LocationId, PrintOrder, StudentHit } from './types'

/**
 * Kitob oqimi — serverdagi `/bookflow` API'si. Qoldiq, so'rov, yuborma va tipografiya
 * buyurtmalari bazada saqlanadi; barcha qoidalar (qoldiq yetarliligi, muddat, ruxsat) serverda tekshiriladi.
 * Har bir amaldan keyin holat serverdan qayta o'qiladi, shuning uchun filial va ombor bir-birini ko'radi.
 */
const EMPTY: BookflowState = {
	version: 1, branches: [], books: [], stock: {}, requests: [], shipments: [], payments: [], sales: [], printOrders: [], movements: [], paymentTermDays: 14, seq: 0,
}

// Dev rejimida store fayli yangilansa, eski yopilmalar eski nusxaga yozib, yangisi bo'sh qolardi
// ("Ma'lumot yuklanmoqda" tugamasligi): shuning uchun sahifa to'liq qayta yuklanadi. Productionda bu kod yo'q.
if (import.meta.hot) import.meta.hot.accept(() => window.location.reload())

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

let loadError: string | null = null
export const getBookflowError = () => loadError

/** Ma'lumot serverdan kamida bir marta kelganmi (kelguncha sahifa bo'sh ko'rinmasligi uchun). */
let loaded = false
export const isBookflowLoaded = () => loaded

const NO_RIGHTS = 'Bu amal uçun huquqingiz yetarli emas.'
function describeLoadError(cause: unknown): string {
	if (!(cause instanceof Error) || cause instanceof TypeError) return 'Server bilan aloqa yöq.'
	// 403 — odatda filial xodimiga filial biriktirilmagan.
	if (cause.message === NO_RIGHTS) return 'Hisobingizga filial biriktirilgan bölmasligi yoki ruxsat yöq. Administratorga murojaat qiling.'
	return cause.message
}

/** Holatni serverdan qayta oladi. Xato bo'lsa oldingi holat qoladi va xato matni `getBookflowError` orqali ko'rinadi. */
export async function refreshBookflow(): Promise<void> {
	try {
		state = await adminApi<BookflowState>('/bookflow/state')
		loaded = true
		loadError = null
	} catch (cause) {
		loadError = describeLoadError(cause)
	}
	emit()
}

/** Qabulda sanalgan son: berilmasa hammasi to'liq keldi. Kamomadda `note` (sabab) shart. */
export interface Counted { lines: { bookId: string; quantity: number }[]; note: string }

const OK: ActionResult = { ok: true }
const fail = (error: string): ActionResult => ({ ok: false, error })

/** Serverga amal yuboradi; muvaffaqiyatli bo'lsa holatni yangilaydi. */
async function act(path: string, method: 'POST' | 'PUT', body?: unknown): Promise<ActionResult> {
	try {
		await adminApi(`/bookflow${path}`, { method, ...(body === undefined ? {} : { body: JSON.stringify(body) }) })
		await refreshBookflow()
		return OK
	} catch (cause) {
		return fail(cause instanceof Error ? cause.message : 'Amalni bajarib bölmadi.')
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
		if (!/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) return Promise.resolve(fail('Tölov muddatini kiriting.'))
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
	receivePrintOrder(orderId: string, counted?: Counted): Promise<ActionResult> {
		return act(`/print-orders/${orderId}/receive`, 'POST', counted)
	},

	/** Filial: yuborilgan kitoblarni sanab qabul qiladi. */
	receiveShipment(shipmentId: string, counted?: Counted): Promise<ActionResult> {
		return act(`/shipments/${shipmentId}/receive`, 'POST', counted)
	},

	/** Filial: pulni berdim (oluvchi "oldim" bosgandagina qarz kamayadi). */
	recordPayment(branchId: string, amount: number, paidOn: string, note: string, receiver?: { kind: string; userId: number | null }): Promise<ActionResult> {
		const value = Number(amount)
		if (!Number.isFinite(value) || value <= 0) return Promise.resolve(fail('Summani kiriting.'))
		return act('/payments', 'POST', {
			branchId, amount: value, ...(paidOn ? { paidOn } : {}), note: note.trim(),
			...(receiver ? { receiverKind: receiver.kind, ...(receiver.userId ? { receiverUserId: receiver.userId } : {}) } : {}),
		})
	},

	/** Oluvchi: "oldim" yoki "olmadim". */
	decidePayment(paymentId: string, accept: boolean, note = ''): Promise<ActionResult> {
		return act(`/payments/${paymentId}/decide`, 'POST', { accept, note: note.trim() })
	},

	/** Noto'g'ri yozilgan to'lovni bekor qiladi (qarz qaytadi). */
	voidPayment(paymentId: string): Promise<ActionResult> {
		return act(`/payments/${paymentId}/void`, 'POST')
	},

	/** Filial: kitobni o'quvchiga berdi (qoldiq kamayadi; kim va qancha pul bergani yoziladi). */
	handOut(input: { branchId: string; bookId: string; quantity: number; studentId: number | null; studentName: string; paid: number; note: string }): Promise<ActionResult> {
		const amount = Math.floor(Number(input.quantity))
		if (!Number.isFinite(amount) || amount <= 0) return Promise.resolve(fail('Sonini kiriting.'))
		if (input.studentName.trim().length < 2) return Promise.resolve(fail('Öquvçi ismini kiriting.'))
		const paid = Number(input.paid)
		if (!Number.isFinite(paid) || paid < 0) return Promise.resolve(fail('Olingan pul notöğri.'))
		return act('/hand-out', 'POST', {
			branchId: input.branchId, bookId: input.bookId, quantity: amount, studentName: input.studentName.trim(),
			...(input.studentId === null ? {} : { studentId: input.studentId }), paid, note: input.note.trim(),
		})
	},

	/** Filial: o'quvchi qisman to'lagan kitob uchun yana pul berdi. */
	collectSale(saleId: string, amount: number): Promise<ActionResult> {
		const value = Number(amount)
		if (!Number.isFinite(value) || value <= 0) return Promise.resolve(fail('Summani kiriting.'))
		return act(`/sales/${saleId}/collect`, 'POST', { amount: value })
	},

	/** Filial: xato yozilgan berishni bekor qiladi (kitob filialga qaytadi). */
	voidSale(saleId: string): Promise<ActionResult> {
		return act(`/sales/${saleId}/void`, 'POST')
	},

	/** Kitob berishda o'quvchini ism bo'yicha qidirish. */
	async searchStudents(query: string): Promise<StudentHit[]> {
		if (query.trim().length < 2) return []
		try {
			return await adminApi<StudentHit[]>(`/bookflow/students?q=${encodeURIComponent(query.trim())}`)
		} catch {
			return []
		}
	},

	/** Ombor mudiri: inventarizatsiya bo'yicha qoldiqni to'g'rilash. */
	adjustStock(location: LocationId, bookId: string, newQuantity: number, note: string): Promise<ActionResult> {
		const target = Math.floor(Number(newQuantity))
		if (!Number.isFinite(target) || target < 0) return Promise.resolve(fail('Qoldiq manfiy bölişi mumkin emas.'))
		return act('/stock/adjust', 'POST', { locationId: location, bookId, quantity: target, note: note.trim() })
	},

	setPaymentTermDays(days: number): Promise<ActionResult> {
		const value = Math.floor(Number(days))
		if (!Number.isFinite(value) || value < 1 || value > 120) return Promise.resolve(fail('Muddat 1–120 kun oraliğida bölsin.'))
		return act('/payment-term', 'PUT', { days: value })
	},
}

export { requestState, shipmentTotal }
export type { PrintOrder }
