import type { OrderStatus } from '../publisher/types'

/** Kitob oqimi: filial → ombor → tipografiya → ombor → filial. */

export type LocationId = string
export const WAREHOUSE: LocationId = 'warehouse'

export interface Branch {
	id: string
	name: string
}

export interface CatalogBook {
	id: string
	title: string
	category: string
	/** Filialga beriladigan narx (bir nusxa, so'm). Yuborma paytida nusxalanadi. */
	price: number
	cover: string
	coverColor: string
}

export interface Line {
	bookId: string
	quantity: number
}

export interface ShipmentLine extends Line {
	/** Yuborilgan paytdagi narx (snapshot). */
	unitPrice: number
}

/** Filialning ombor mudiridan so'rovi. */
export interface BookRequest {
	id: string
	number: string
	branchId: string
	createdAt: string
	lines: Line[]
	note: string
	cancelled: boolean
	/** Shu so'rov uchun tipografiyaga berilgan buyurtmalar. */
	printOrderIds: string[]
}

/** Ombordan filialga yuborilgan kitoblar. Qarz va muddat shu yerda yuradi. */
export interface Shipment {
	id: string
	number: string
	requestId: string
	branchId: string
	shippedAt: string
	/** To'lov muddati: YYYY-MM-DD */
	dueDate: string
	lines: ShipmentLine[]
	/** Filial kitoblarni qabul qilgan vaqt. */
	receivedAt: string | null
	/** Ombor mudiri "to'landi" belgilagan vaqt. */
	paidAt: string | null
}

/** Ombor mudirining tipografiyaga buyurtmasi (bosqichlar nashriyot portali bilan bir xil). */
export interface PrintOrder {
	id: string
	number: string
	createdAt: string
	status: OrderStatus
	lines: Line[]
	requestIds: string[]
	note: string
	/** Ombor mudiri tayyor kitoblarni omborga qabul qilgan vaqt. */
	receivedAt: string | null
}

export type MovementKind = 'shipment_out' | 'shipment_in' | 'print_in' | 'handed_out' | 'adjust'

/** Har bir kitob harakati yoziladi: kitob qayerga ketgani doim ko'rinadi. */
export interface Movement {
	id: string
	at: string
	locationId: LocationId
	bookId: string
	/** Musbat — kirim, manfiy — chiqim. */
	delta: number
	kind: MovementKind
	note: string
}

export interface BookflowState {
	version: 1
	branches: Branch[]
	books: CatalogBook[]
	/** stock[joy][kitob] = nusxa soni */
	stock: Record<LocationId, Record<string, number>>
	requests: BookRequest[]
	shipments: Shipment[]
	printOrders: PrintOrder[]
	movements: Movement[]
	/** Filialga to'lov muddati (kun) — yuborishda standart qiymat. */
	paymentTermDays: number
	seq: number
}

export type RequestState = 'new' | 'ordered' | 'partial' | 'shipped' | 'closed' | 'cancelled'
export type PaymentState = 'paid' | 'overdue' | 'due_soon' | 'open'

export type ActionResult = { ok: true } | { ok: false; error: string }
