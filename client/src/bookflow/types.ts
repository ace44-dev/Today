import type { OrderStatus } from '../publisher/types'

/** Kitob oqimi: filial → ombor → tipografiya → ombor → filial. */

export type LocationId = string
export const WAREHOUSE: LocationId = 'warehouse'

export interface Branch {
	id: string
	name: string
	/** Haqiqiy filial (o'chirilgan filialning eski yozuvlarida bo'sh). */
	filialId?: number | null
}

export interface CatalogBook {
	id: string
	title: string
	category: string
	/** Filialga beriladigan narx (bir nusxa, so'm). Yuborma paytida nusxalanadi. */
	price: number
	cover: string
	coverColor: string
	/** Katalogda faol emas (arxiv): yangi so'rov va buyurtmada tanlanmaydi, eski yozuvlarda nomi ko'rinadi. */
	active: boolean
}

export interface Line {
	bookId: string
	quantity: number
}

export interface ShipmentLine extends Line {
	/** Yuborilgan paytdagi narx (snapshot). */
	unitPrice: number
	/** Ombor yuborgan son. `quantity` — qabul qilingandan keyin filialga haqiqatda kelgan son (kamomad bo'lsa kam). */
	sentQuantity?: number
}

/** Tipografiya buyurtmasi qatori: `receivedQuantity` — ombor sanab qabul qilgan son. */
export interface PrintLine extends Line {
	receivedQuantity?: number | null
	/** Buyurtma berilgan paytdagi katalog narxi (nusxa). */
	unitPrice?: number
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
	/** Kamomad bo'lsa, filial yozgan sabab. */
	receiveNote?: string
	/** To'liq yopilgan sana (filial topshirgan pul yuborma narxini qoplagan paytdan): YYYY-MM-DD. Qisman bo'lsa null. */
	paidAt: string | null
	/** Shu yubormaga hisoblangan topshirilgan pul (eng eski yubormadan boshlab yopiladi). */
	paidAmount: number
}

/** Filial ombor mudiriga topshirgan pul; faqat ombor mudiri yozadi. */
export interface Payment {
	id: string
	branchId: string
	amount: number
	/** Pul topshirilgan sana: YYYY-MM-DD. */
	paidOn: string
	note: string
	createdAt: string
	/** Yozgan xodim ismi. */
	by: string | null
	status?: PayStatus
	receiverKind?: ReceiverKind
	receiverUserId?: number | null
	receiverName?: string | null
	decidedBy?: string | null
	decidedAt?: string | null
	rejectNote?: string
	branchName?: string | null
}

/** Pul ikki tomonlama: bergan "berdim", oluvchi "oldim" (qarz shundagina kamayadi) yoki "olmadim". */
export type PayStatus = 'pending' | 'confirmed' | 'rejected'
export type ReceiverKind = 'warehouse' | 'chief_accountant' | 'accountant'
export interface PayReceiver { kind: ReceiverKind; userId: number | null; label: string }

/** Filial kitobni o'quvchiga berdi: kim, narx (nusxa), olingan pul. */
/** O'quvchi bergan pulning bitta qismi (qachon va qancha). */
export interface SalePayment {
	id: string
	amount: number
	at: string
}

export interface Sale {
	id: string
	branchId: string
	studentId: number | null
	studentName: string
	bookId: string
	quantity: number
	unitPrice: number
	/** O'quvchidan olingan pul (qisman bo'lishi mumkin). */
	paid: number
	/** O'quvchi pulni necha marta va qachon bergani. */
	payments: SalePayment[]
	note: string
	createdAt: string
}

export interface StudentHit {
	id: number
	fullName: string
	groupName: string
}

/** Ombor mudirining tipografiyaga buyurtmasi (bosqichlar nashriyot portali bilan bir xil). */
export interface PrintOrder {
	id: string
	number: string
	createdAt: string
	status: OrderStatus
	lines: PrintLine[]
	requestIds: string[]
	note: string
	/** Ombor mudiri tayyor kitoblarni omborga qabul qilgan vaqt. */
	receivedAt: string | null
	/** Kamomad bo'lsa, ombor yozgan sabab. */
	receiveNote?: string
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
	payments: Payment[]
	/** Tasdiq kutayotgan va rad etilgan "berdim"lar. */
	paymentRequests?: Payment[]
	sales: Sale[]
	printOrders: PrintOrder[]
	movements: Movement[]
	/** Filialga to'lov muddati (kun) — yuborishda standart qiymat. */
	paymentTermDays: number
	seq: number
}

export type RequestState = 'new' | 'ordered' | 'partial' | 'shipped' | 'closed' | 'cancelled'
export type PaymentState = 'paid' | 'overdue' | 'due_soon' | 'open'

export type ActionResult = { ok: true } | { ok: false; error: string }

/** Ombor ↔ nashriyot hisobi: omborga kelgan tipografiya buyurtmalari va ombor yozgan to'lovlar. */
export interface SupplierOrder {
	id: string
	number: string
	createdAt: string
	receivedAt: string | null
	status: OrderStatus
	/** Qabul qilingan buyurtma uchun kelgan son × narx; kelmaganlar uchun buyurtma qiymati. */
	total: number
	paid: number
	paidAt: string | null
}
export interface SupplierPayment { id: string; amount: number; paidOn: string; note: string; createdAt: string; by: string | null; status?: PayStatus; decidedBy?: string | null; decidedAt?: string | null; rejectNote?: string }
export interface SupplierLedgerData {
	orders: SupplierOrder[]
	payments: SupplierPayment[]
	/** "Berdim" deyilgan, naşriyot hali tasdiqlamagan yoki rad etgan to'lovlar. */
	paymentRequests: SupplierPayment[]
	/** Tasdiq kutayotgan summa. */
	awaiting: number
	owed: number
	paid: number
	debt: number
	/** Hali omborga kelmagan buyurtmalar qiymati (qarzga hali kirmagan). */
	pending: number
}
