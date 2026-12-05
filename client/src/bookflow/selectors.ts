import type {
	BookflowState,
	BookRequest,
	Line,
	LocationId,
	PaymentState,
	PrintOrder,
	RequestState,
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

/** Shu filial bo'yicha qarz (to'lanmagan yuborma summalari). */
export function branchDebt(shipments: Shipment[], branchId: string | null): number {
	return shipments
		.filter(shipment => !shipment.paidAt && (branchId === null || shipment.branchId === branchId))
		.reduce((sum, shipment) => sum + shipmentTotal(shipment), 0)
}

export function overdueShipments(shipments: Shipment[], now: Date, branchId: string | null = null): Shipment[] {
	return shipments.filter(
		shipment => (branchId === null || shipment.branchId === branchId) && paymentState(shipment, now) === 'overdue',
	)
}
