import type {
	BookflowState,
	BookRequest,
	Line,
	LocationId,
	Payment,
	PaymentState,
	PrintOrder,
	RequestState,
	Sale,
	Shipment,
} from './types'

export { formatSum } from '../publisher/orderStatus'

const DAY_MS = 86_400_000

export const REQUEST_STATE_LABEL: Record<RequestState, string> = {
	new: 'Yangi',
	ordered: 'Tipografiyada',
	partial: 'Qisman yuborilgan',
	shipped: 'Yo‘lda',
	closed: 'Yopilgan',
	cancelled: 'Bekor qilingan',
}

export const PAYMENT_STATE_LABEL: Record<PaymentState, string> = {
	paid: 'To‘langan',
	overdue: 'Muddati o‘tgan',
	due_soon: 'Muddat yaqin',
	open: 'To‘lov kutilmoqda',
}

export const isoDate = (date: Date): string => {
	const pad = (value: number) => String(value).padStart(2, '0')
	return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

export const addDays = (date: Date, days: number): Date => new Date(date.getTime() + days * DAY_MS)

const startOfDay = (value: Date): number => new Date(value.getFullYear(), value.getMonth(), value.getDate()).getTime()

/** Muddatgacha qolgan kun (manfiy — o'tib ketgan). */
export function daysUntil(dueDate: string, now: Date): number {
	const [year, month, day] = dueDate.split('-').map(Number)
	return Math.round((new Date(year, month - 1, day).getTime() - startOfDay(now)) / DAY_MS)
}

export const shipmentTotal = (shipment: Shipment): number =>
	shipment.lines.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0)

/** Yubormaning hali to'lanmagan qismi. */
export const shipmentDue = (shipment: Shipment): number => Math.max(shipmentTotal(shipment) - (shipment.paidAmount ?? 0), 0)

export const saleTotal = (sale: Sale): number => sale.unitPrice * sale.quantity
/** O'quvchi hali bermagan pul. */
export const saleOwed = (sale: Sale): number => Math.max(saleTotal(sale) - sale.paid, 0)

const inBranch = (id: string, branchId: string | null) => branchId === null || id === branchId
export const collectedFromStudents = (sales: Sale[], branchId: string | null): number =>
	sales.filter(sale => inBranch(sale.branchId, branchId)).reduce((sum, sale) => sum + sale.paid, 0)
export const studentsOwe = (sales: Sale[], branchId: string | null): number =>
	sales.filter(sale => inBranch(sale.branchId, branchId)).reduce((sum, sale) => sum + saleOwed(sale), 0)
export const handedOverTotal = (payments: Payment[], branchId: string | null): number =>
	payments.filter(payment => inBranch(payment.branchId, branchId)).reduce((sum, payment) => sum + payment.amount, 0)
/** Filialning qo'lida qolgan pul: o'quvchilardan yig'ilgan − ombor mudiriga topshirilgan. */
export const cashInHand = (sales: Sale[], payments: Payment[], branchId: string | null): number =>
	Math.max(collectedFromStudents(sales, branchId) - handedOverTotal(payments, branchId), 0)

export const countCopies = (lines: Line[]): number => lines.reduce((sum, line) => sum + line.quantity, 0)

export function paymentState(shipment: Shipment, now: Date): PaymentState {
	if (shipment.paidAt) return 'paid'
	const left = daysUntil(shipment.dueDate, now)
	if (left < 0) return 'overdue'
	return left <= 3 ? 'due_soon' : 'open'
}

/** "3 kun qoldi" | "Bugun" | "5 kun kechikdi" */
export function dueLabel(shipment: Shipment, now: Date): string {
	if (shipment.paidAt) return 'To‘langan'
	const left = daysUntil(shipment.dueDate, now)
	if (left === 0) return 'Bugun oxirgi kun'
	return left > 0 ? `${left} kun qoldi` : `${-left} kun kechikdi`
}

export function shippedQuantity(request: BookRequest, shipments: Shipment[], bookId: string): number {
	return shipments
		.filter(shipment => shipment.requestId === request.id)
		.reduce((sum, shipment) => sum + shipment.lines.filter(line => line.bookId === bookId).reduce((s, line) => s + line.quantity, 0), 0)
}

/** So'rovning hali yuborilmagan qismi. */
export function outstandingLines(request: BookRequest, shipments: Shipment[]): Line[] {
	return request.lines
		.map(line => ({ bookId: line.bookId, quantity: Math.max(line.quantity - shippedQuantity(request, shipments, line.bookId), 0) }))
		.filter(line => line.quantity > 0)
}

export function requestState(request: BookRequest, state: Pick<BookflowState, 'shipments' | 'printOrders'>): RequestState {
	if (request.cancelled) return 'cancelled'
	const own = state.shipments.filter(shipment => shipment.requestId === request.id)
	if (outstandingLines(request, state.shipments).length === 0) {
		return own.every(shipment => shipment.receivedAt) ? 'closed' : 'shipped'
	}
	const waitingPrint = state.printOrders.some(order => request.printOrderIds.includes(order.id) && !order.receivedAt)
	if (waitingPrint) return 'ordered'
	return own.length > 0 ? 'partial' : 'new'
}

export const stockOf = (state: BookflowState, location: LocationId, bookId: string): number =>
	state.stock[location]?.[bookId] ?? 0

export function totalStock(state: BookflowState, location: LocationId): number {
	return Object.values(state.stock[location] ?? {}).reduce((sum, quantity) => sum + quantity, 0)
}

export const bookById = (state: BookflowState, bookId: string) => state.books.find(book => book.id === bookId)
export const branchName = (state: BookflowState, branchId: string) =>
	state.branches.find(branch => branch.id === branchId)?.name ?? '—'

/** Tipografiya hali yetkazmagan, ombor ham qabul qilmagan buyurtmalar. */
export const openPrintOrders = (orders: PrintOrder[]): PrintOrder[] => orders.filter(order => !order.receivedAt)

/** Shu filial bo'yicha qarz: yuborma narxi − topshirilgan pul. */
export function branchDebt(shipments: Shipment[], branchId: string | null): number {
	return shipments.filter(shipment => inBranch(shipment.branchId, branchId)).reduce((sum, shipment) => sum + shipmentDue(shipment), 0)
}

export function overdueShipments(shipments: Shipment[], now: Date, branchId: string | null = null): Shipment[] {
	return shipments.filter(
		shipment => (branchId === null || shipment.branchId === branchId) && paymentState(shipment, now) === 'overdue',
	)
}

/** Filial kam qabul qilgan kitoblar soni (qabul qilingan yuborma uchun). */
export function shortageOf(shipment: Shipment): number {
	if (!shipment.receivedAt) return 0
	return shipment.lines.reduce((sum, line) => sum + Math.max((line.sentQuantity ?? line.quantity) - line.quantity, 0), 0)
}

/** Tipografiyadan kam kelgan kitoblar soni (qabul qilingan buyurtma uchun). */
export function printShortageOf(order: PrintOrder): number {
	if (!order.receivedAt) return 0
	return order.lines.reduce((sum, line) => sum + Math.max(line.quantity - (line.receivedQuantity ?? line.quantity), 0), 0)
}
