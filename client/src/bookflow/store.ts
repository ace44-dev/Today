import { NEXT_STATUS } from '../publisher/orderStatus'
import { addDays, bookById, isoDate, outstandingLines, requestState, shipmentTotal, stockOf } from './selectors'
import {
	WAREHOUSE,
	type ActionResult,
	type BookflowState,
	type CatalogBook,
	type Line,
	type LocationId,
	type Movement,
	type MovementKind,
	type PrintOrder,
	type Shipment,
} from './types'

/**
 * Namuna (mock) ombori. Backend tayyor bo'lguncha ma'lumot brauzerning
 * `localStorage`ida saqlanadi — shuning uchun filial, ombor va boshqa
 * oynalar bir-birining o'zgarishini ko'radi. API ulanganda faqat shu
 * fayl (va `BookflowContext`) almashtiriladi, sahifalar o'zgarmaydi.
 */
const STORAGE_KEY = 'today_bookflow_mock_v1'
const fail = (error: string): ActionResult => ({ ok: false, error })
const OK: ActionResult = { ok: true }

const DAY = 86_400_000
const ago = (days: number, hours = 0) => new Date(Date.now() - days * DAY - hours * 3_600_000).toISOString()

const BOOKS: CatalogBook[] = [
	{ id: 'math-7', title: 'Matematika 7-sinf', category: 'Darslik', price: 68000, cover: 'MATEMATIKA', coverColor: '#315b52' },
	{ id: 'uzbek-5', title: 'Ona tili 5-sinf', category: 'Darslik', price: 54000, cover: 'ONA TILI', coverColor: '#bd623f' },
	{ id: 'ielts', title: 'IELTS Practice Tests', category: 'Chet tili', price: 145000, cover: 'IELTS\nPRACTICE', coverColor: '#536b8c' },
	{ id: 'english-file', title: 'English File Elementary', category: 'Chet tili', price: 120000, cover: 'ENGLISH\nFILE', coverColor: '#b58a40' },
	{ id: 'bio-atlas', title: 'Biologiya atlas', category: 'Atlas', price: 98000, cover: 'BIOLOGIYA', coverColor: '#59734e' },
	{ id: 'chem-8', title: 'Kimyo 8-sinf', category: 'Darslik', price: 72000, cover: 'KIMYO', coverColor: '#657997' },
	{ id: 'phys-9', title: 'Fizika 9-sinf', category: 'Darslik', price: 65000, cover: 'FIZIKA', coverColor: '#8c5e61' },
	{ id: 'rus-6', title: 'Rus tili 6-sinf', category: 'Chet tili', price: 58000, cover: 'РУССКИЙ\nЯЗЫК', coverColor: '#63848a' },
]

const priceOf = (bookId: string) => BOOKS.find(book => book.id === bookId)?.price ?? 0
const pad4 = (value: number) => String(value).padStart(4, '0')

function seedState(): BookflowState {
	const year = new Date().getFullYear()
	const shipment = (n: number, requestId: string, branchId: string, shippedDays: number, dueInDays: number, lines: Line[], received: boolean, paid: boolean): Shipment => ({
		id: `ship-${n}`,
		number: `YU-${year}-${pad4(n)}`,
		requestId,
		branchId,
		shippedAt: ago(shippedDays),
		dueDate: isoDate(addDays(new Date(), dueInDays)),
		lines: lines.map(line => ({ ...line, unitPrice: priceOf(line.bookId) })),
		receivedAt: received ? ago(Math.max(shippedDays - 1, 0)) : null,
		paidAt: paid ? ago(Math.max(shippedDays - 9, 0)) : null,
	})

	const shipments: Shipment[] = [
		shipment(1, 'req-1', 'yunusobod', 38, -24, [{ bookId: 'ielts', quantity: 10 }, { bookId: 'chem-8', quantity: 5 }], true, true),
		shipment(2, 'req-2', 'chilonzor', 20, -6, [{ bookId: 'math-7', quantity: 20 }, { bookId: 'phys-9', quantity: 8 }], true, false),
		shipment(3, 'req-3', 'roziy', 2, 12, [{ bookId: 'english-file', quantity: 10 }, { bookId: 'ielts', quantity: 6 }], false, false),
		shipment(4, 'req-5', 'yunusobod', 1, 13, [{ bookId: 'chem-8', quantity: 15 }], false, false),
	]

	const stock: BookflowState['stock'] = {
		[WAREHOUSE]: { 'math-7': 120, 'uzbek-5': 80, ielts: 15, 'english-file': 40, 'bio-atlas': 0, 'chem-8': 10, 'phys-9': 60, 'rus-6': 10 },
		roziy: { 'math-7': 12, ielts: 4, 'english-file': 9 },
		chilonzor: { 'math-7': 20, 'uzbek-5': 6, 'phys-9': 8 },
		yunusobod: { ielts: 10, 'chem-8': 5 },
	}

	let seq = 100
	const movements: Movement[] = []
	const push = (at: string, locationId: LocationId, bookId: string, delta: number, kind: MovementKind, note: string) =>
		movements.push({ id: `mov-${seq++}`, at, locationId, bookId, delta, kind, note })
	for (const item of shipments) {
		for (const line of item.lines) {
			push(item.shippedAt, WAREHOUSE, line.bookId, -line.quantity, 'shipment_out', `${item.number} · filialga yuborildi`)
			if (item.receivedAt) push(item.receivedAt, item.branchId, line.bookId, line.quantity, 'shipment_in', `${item.number} · filial qabul qildi`)
		}
	}
	// Hisob yopilishi uchun: har bir joy/kitobdagi qoldiq bilan harakatlar yig'indisi farqi — boshlang'ich qoldiq.
	for (const [location, books] of Object.entries(stock)) {
		for (const bookId of BOOKS.map(book => book.id)) {
			const moved = movements.filter(item => item.locationId === location && item.bookId === bookId).reduce((sum, item) => sum + item.delta, 0)
			const base = (books[bookId] ?? 0) - moved
			if (base !== 0) push(ago(60), location, bookId, base, 'adjust', 'Boshlang‘ich qoldiq')
		}
	}
	movements.sort((a, b) => b.at.localeCompare(a.at))

	return {
		version: 1,
		branches: [
			{ id: 'roziy', name: 'Roziy' },
			{ id: 'chilonzor', name: 'Chilonzor' },
			{ id: 'yunusobod', name: 'Yunusobod' },
		],
		books: BOOKS,
		stock,
		requests: [
			{ id: 'req-5', number: `SO-${year}-0005`, branchId: 'yunusobod', createdAt: ago(3), lines: [{ bookId: 'chem-8', quantity: 15 }, { bookId: 'rus-6', quantity: 30 }], note: 'Rus tili guruhlari uchun', cancelled: false, printOrderIds: ['print-1'] },
			{ id: 'req-4', number: `SO-${year}-0004`, branchId: 'roziy', createdAt: ago(0, 1), lines: [{ bookId: 'ielts', quantity: 30 }, { bookId: 'bio-atlas', quantity: 20 }], note: 'Yangi guruhlar ochilmoqda', cancelled: false, printOrderIds: [] },
			{ id: 'req-3', number: `SO-${year}-0003`, branchId: 'roziy', createdAt: ago(5), lines: [{ bookId: 'english-file', quantity: 10 }, { bookId: 'ielts', quantity: 6 }], note: '', cancelled: false, printOrderIds: [] },
			{ id: 'req-2', number: `SO-${year}-0002`, branchId: 'chilonzor', createdAt: ago(22), lines: [{ bookId: 'math-7', quantity: 20 }, { bookId: 'phys-9', quantity: 8 }], note: '', cancelled: false, printOrderIds: [] },
			{ id: 'req-1', number: `SO-${year}-0001`, branchId: 'yunusobod', createdAt: ago(40), lines: [{ bookId: 'ielts', quantity: 10 }, { bookId: 'chem-8', quantity: 5 }], note: '', cancelled: false, printOrderIds: [] },
		],
		shipments: shipments.sort((a, b) => b.shippedAt.localeCompare(a.shippedAt)),
		printOrders: [
			{ id: 'print-2', number: `TP-${year}-0002`, createdAt: ago(6), status: 'delivered', lines: [{ bookId: 'english-file', quantity: 50 }], requestIds: [], note: 'Ombor zaxirasi', receivedAt: null },
			{ id: 'print-1', number: `TP-${year}-0001`, createdAt: ago(3), status: 'preparing', lines: [{ bookId: 'rus-6', quantity: 20 }], requestIds: ['req-5'], note: 'Yunusobod so‘rovi uchun', receivedAt: null },
		],
		movements,
		paymentTermDays: 14,
		seq,
	}
}

function load(): BookflowState {
	try {
		const raw = window.localStorage.getItem(STORAGE_KEY)
		if (raw) {
			const parsed = JSON.parse(raw) as BookflowState
			if (parsed?.version === 1) return parsed
		}
	} catch {
		// buzilgan yozuv — qaytadan boshlaymiz
	}
	return seedState()
}

let state: BookflowState = load()
const listeners = new Set<() => void>()

function persist(next: BookflowState) {
	state = next
	try {
		window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
	} catch {
		// xotira to'lgan bo'lsa ham ilova ishlashda davom etadi
	}
	listeners.forEach(listener => listener())
}

window.addEventListener('storage', event => {
	if (event.key !== STORAGE_KEY) return
	state = load()
	listeners.forEach(listener => listener())
})

export const getBookflowState = () => state
export const subscribeBookflow = (listener: () => void) => {
	listeners.add(listener)
	return () => {
		listeners.delete(listener)
	}
}

/** Holatning nusxasida ishlaydi; faqat muvaffaqiyatli bo'lsa saqlaydi. */
function run(change: (draft: BookflowState) => ActionResult): ActionResult {
	const draft = structuredClone(state)
	const result = change(draft)
	if (result.ok) persist(draft)
	return result
}

const nextSeq = (draft: BookflowState) => ++draft.seq
const nowIso = () => new Date().toISOString()

function cleanLines(draft: BookflowState, lines: Line[]): Line[] | string {
	const merged = new Map<string, number>()
	for (const line of lines) {
		const quantity = Math.floor(Number(line.quantity))
		if (!Number.isFinite(quantity) || quantity <= 0) continue
		if (!bookById(draft, line.bookId)) return 'Kitob katalogda topilmadi.'
		merged.set(line.bookId, (merged.get(line.bookId) ?? 0) + quantity)
	}
	if (merged.size === 0) return 'Kamida bitta kitob va soni kerak.'
	return [...merged].map(([bookId, quantity]) => ({ bookId, quantity }))
}

function move(draft: BookflowState, location: LocationId, bookId: string, delta: number, kind: MovementKind, note: string) {
	const row = (draft.stock[location] ??= {})
	row[bookId] = (row[bookId] ?? 0) + delta
	draft.movements.unshift({ id: `mov-${nextSeq(draft)}`, at: nowIso(), locationId: location, bookId, delta, kind, note })
}

const yearNumber = (prefix: string, count: number) => `${prefix}-${new Date().getFullYear()}-${pad4(count)}`

export const bookflow = {
	/** Filial: ombor mudiridan kitob so'raydi. */
	createRequest(branchId: string, lines: Line[], note: string): ActionResult {
		return run(draft => {
			if (!draft.branches.some(branch => branch.id === branchId)) return fail('Filial topilmadi.')
			const cleaned = cleanLines(draft, lines)
			if (typeof cleaned === 'string') return fail(cleaned)
			const id = `req-${nextSeq(draft)}`
			draft.requests.unshift({ id, number: yearNumber('SO', draft.requests.length + 1), branchId, createdAt: nowIso(), lines: cleaned, note: note.trim(), cancelled: false, printOrderIds: [] })
			return OK
		})
	},

	/** Hech narsa yuborilmagan so'rovni bekor qilish. */
	cancelRequest(requestId: string): ActionResult {
		return run(draft => {
			const request = draft.requests.find(item => item.id === requestId)
			if (!request) return fail('So‘rov topilmadi.')
			if (draft.shipments.some(item => item.requestId === requestId)) return fail('Kitob yuborilgan so‘rovni bekor qilib bo‘lmaydi.')
			request.cancelled = true
			return OK
		})
	},

	/** Ombor mudiri: omborda bor kitobni so'rovga yuboradi (tipografiyasiz). */
	shipRequest(requestId: string, lines: Line[], dueDate: string): ActionResult {
		return run(draft => {
			const request = draft.requests.find(item => item.id === requestId)
			if (!request || request.cancelled) return fail('So‘rov topilmadi.')
			if (!/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) return fail('To‘lov muddatini kiriting.')
			const cleaned = cleanLines(draft, lines)
			if (typeof cleaned === 'string') return fail(cleaned)
			const left = outstandingLines(request, draft.shipments)
			for (const line of cleaned) {
				const book = bookById(draft, line.bookId)
				const need = left.find(item => item.bookId === line.bookId)?.quantity ?? 0
				if (line.quantity > need) return fail(`“${book?.title}”: so‘ralganidan ko‘p yuborib bo‘lmaydi (qolgan ${need} ta).`)
				if (line.quantity > stockOf(draft, WAREHOUSE, line.bookId)) return fail(`“${book?.title}”: omborda yetarli emas (${stockOf(draft, WAREHOUSE, line.bookId)} ta bor).`)
			}
			const id = `ship-${nextSeq(draft)}`
			const number = yearNumber('YU', draft.shipments.length + 1)
			draft.shipments.unshift({
				id,
				number,
				requestId,
				branchId: request.branchId,
				shippedAt: nowIso(),
				dueDate,
				lines: cleaned.map(line => ({ ...line, unitPrice: bookById(draft, line.bookId)?.price ?? 0 })),
				receivedAt: null,
				paidAt: null,
			})
			for (const line of cleaned) move(draft, WAREHOUSE, line.bookId, -line.quantity, 'shipment_out', `${number} · ${request.number} so‘rovi`)
			return OK
		})
	},

	/** Ombor mudiri: yetmagan kitoblarni tipografiyaga buyurtma qiladi (so'rovga bog'lanishi mumkin). */
	createPrintOrder(lines: Line[], requestIds: string[], note: string): ActionResult {
		return run(draft => {
			const cleaned = cleanLines(draft, lines)
			if (typeof cleaned === 'string') return fail(cleaned)
			const id = `print-${nextSeq(draft)}`
			draft.printOrders.unshift({ id, number: yearNumber('TP', draft.printOrders.length + 1), createdAt: nowIso(), status: 'new', lines: cleaned, requestIds, note: note.trim(), receivedAt: null })
			for (const request of draft.requests) if (requestIds.includes(request.id)) request.printOrderIds.push(id)
			return OK
		})
	},

	/** Faqat namuna rejimi: tipografiya bosqichini o'zi siljitgandek ko'rsatadi. */
	advancePrintOrder(orderId: string): ActionResult {
		return run(draft => {
			const order = draft.printOrders.find(item => item.id === orderId)
			if (!order || order.status === 'delivered') return fail('Buyurtma allaqachon yetkazilgan.')
			order.status = NEXT_STATUS[order.status]
			return OK
		})
	},

	/** Tipografiya yetkazgan kitoblarni omborga qabul qilish. */
	receivePrintOrder(orderId: string): ActionResult {
		return run(draft => {
			const order = draft.printOrders.find(item => item.id === orderId)
			if (!order) return fail('Buyurtma topilmadi.')
			if (order.status !== 'delivered') return fail('Tipografiya hali yetkazganini tasdiqlamagan.')
			if (order.receivedAt) return fail('Bu buyurtma allaqachon qabul qilingan.')
			order.receivedAt = nowIso()
			for (const line of order.lines) move(draft, WAREHOUSE, line.bookId, line.quantity, 'print_in', `${order.number} · tipografiyadan keldi`)
			return OK
		})
	},

	/** Filial: yuborilgan kitoblarni sanab qabul qiladi. */
	receiveShipment(shipmentId: string): ActionResult {
		return run(draft => {
			const shipment = draft.shipments.find(item => item.id === shipmentId)
			if (!shipment) return fail('Yuborma topilmadi.')
			if (shipment.receivedAt) return fail('Bu yuborma allaqachon qabul qilingan.')
			shipment.receivedAt = nowIso()
			for (const line of shipment.lines) move(draft, shipment.branchId, line.bookId, line.quantity, 'shipment_in', `${shipment.number} · omborxonadan qabul qilindi`)
			return OK
		})
	},

	/** Ombor mudiri: filial pulni moliyachiga topshirgach "to'landi" belgilaydi. */
	setShipmentPaid(shipmentId: string, paid: boolean): ActionResult {
		return run(draft => {
			const shipment = draft.shipments.find(item => item.id === shipmentId)
			if (!shipment) return fail('Yuborma topilmadi.')
			shipment.paidAt = paid ? nowIso() : null
			return OK
		})
	},

	/** Filial: kitobni o'quvchiga berdi (qoldiq kamayadi, yozuv qoladi). */
	handOut(branchId: string, bookId: string, quantity: number, note: string): ActionResult {
		return run(draft => {
			const amount = Math.floor(Number(quantity))
			if (!Number.isFinite(amount) || amount <= 0) return fail('Sonini kiriting.')
			if (amount > stockOf(draft, branchId, bookId)) return fail(`Filialda faqat ${stockOf(draft, branchId, bookId)} ta bor.`)
			move(draft, branchId, bookId, -amount, 'handed_out', note.trim() || 'O‘quvchiga berildi')
			return OK
		})
	},

	/** Ombor mudiri: inventarizatsiya bo'yicha qoldiqni to'g'rilash. */
	adjustStock(location: LocationId, bookId: string, newQuantity: number, note: string): ActionResult {
		return run(draft => {
			const target = Math.floor(Number(newQuantity))
			if (!Number.isFinite(target) || target < 0) return fail('Qoldiq manfiy bo‘lishi mumkin emas.')
			const delta = target - stockOf(draft, location, bookId)
			if (delta === 0) return fail('Qoldiq o‘zgarmadi.')
			move(draft, location, bookId, delta, 'adjust', note.trim() || 'Inventarizatsiya')
			return OK
		})
	},

	setPaymentTermDays(days: number): ActionResult {
		return run(draft => {
			const value = Math.floor(Number(days))
			if (!Number.isFinite(value) || value < 1 || value > 120) return fail('Muddat 1–120 kun oralig‘ida bo‘lsin.')
			draft.paymentTermDays = value
			return OK
		})
	},

	/** Namuna ma'lumotlarni boshidan tiklash. */
	resetDemo(): ActionResult {
		persist(seedState())
		return OK
	},
}

export { requestState, shipmentTotal }
export type { PrintOrder }
