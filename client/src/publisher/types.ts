export type OrderStatus =
	| 'new'
	| 'preparing'
	| 'ready'
	| 'delivering'
	| 'delivered'

export type OrderStatusFilter = OrderStatus | 'all'

export interface OrderLine {
	bookId: string
	title: string
	/** Buyurtma berilgan paytdagi narx (snapshot) */
	unitPrice: number
	quantity: number
}

export interface Order {
	/** Serverdagi buyurtma identifikatori (API rejimida). */
	id?: number
	/** Odam o'qiydigan buyurtma raqami, masalan ORD-2026-0142 */
	number: string
	studentName: string
	phone: string
	branch: string
	/** Mahalliy vaqt: 2026-12-01T09:12:00 */
	createdAt: string
	status: OrderStatus
	/** Shu buyurtma bo'yicha to'langan summa. */
	paid?: number
	lines: OrderLine[]
	note?: string
}

export type SortKey = 'newest' | 'oldest' | 'amount'
