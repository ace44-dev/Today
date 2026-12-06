import { formatSum, orderTotal } from './orderStatus'
import type { PublisherPayment } from './PublisherDataContext'
import type { Order } from './types'

export type PayState = 'paid' | 'partial' | 'unpaid' | 'overdue'

export const PAY_LABEL: Record<PayState, string> = {
	paid: 'To‘langan',
	partial: 'Qisman',
	unpaid: 'To‘lanmagan',
	overdue: 'Muddati o‘tgan',
}

export const DEFAULT_TERM_DAYS = 14
const DAY = 86_400_000

/** Hali to'lanmagan qoldiq (manfiy bo'lmaydi). */
export const orderDue = (order: Order) => Math.max(orderTotal(order) - (order.paid ?? 0), 0)

/** To'lov muddati: buyurtma sanasidan `term` kun keyin. */
export function dueDate(order: Order, term: number): Date {
	const date = new Date(order.createdAt)
	date.setHours(0, 0, 0, 0)
	return new Date(date.getTime() + term * DAY)
}

/** Muddatdan necha kun o'tgan (musbat bo'lsa kechikkan). */
export function daysLate(order: Order, now: Date, term: number): number {
	return Math.floor((now.getTime() - dueDate(order, term).getTime()) / DAY)
}

export function payState(order: Order, now: Date, term: number): PayState {
	const total = orderTotal(order)
	const due = orderDue(order)
	if (total <= 0 || due <= 0) return 'paid'
	if (daysLate(order, now, term) > 0) return 'overdue'
	return (order.paid ?? 0) > 0 ? 'partial' : 'unpaid'
}

export const PAY_TONE: Record<PayState, 'ok' | 'warn' | 'neutral' | 'danger'> = {
	paid: 'ok',
	partial: 'warn',
	unpaid: 'neutral',
	overdue: 'danger',
}

export const AGING = [
	{ key: 'current', label: 'Muddati kelmagan', match: (late: number) => late <= 0 },
	{ key: 'd15', label: '1–15 kun kechikkan', match: (late: number) => late >= 1 && late <= 15 },
	{ key: 'd30', label: '16–30 kun kechikkan', match: (late: number) => late >= 16 && late <= 30 },
	{ key: 'd30p', label: '30 kundan ko‘p', match: (late: number) => late > 30 },
] as const

/** Qarz yoshi: qoldiq summalar muddat bo'yicha guruhlanadi. */
export function aging(orders: Order[], now: Date, term: number) {
	return AGING.map(bucket => {
		const rows = orders.filter(order => orderDue(order) > 0 && bucket.match(daysLate(order, now, term)))
		return { ...bucket, count: rows.length, sum: rows.reduce((sum, order) => sum + orderDue(order), 0) }
	})
}

export interface StatementRow { date: string; kind: 'order' | 'payment'; doc: string; note: string; debit: number; credit: number; balance: number }

/** Akt sverka: filial bo'yicha buyurtmalar (qarz) va to'lovlar (kredit), yig'ilib boruvchi qoldiq bilan. */
export function statement(branch: string, orders: Order[], payments: PublisherPayment[]): StatementRow[] {
	const items = [
		...orders.filter(order => order.branch === branch && orderTotal(order) > 0).map(order => ({ date: order.createdAt.slice(0, 10), sort: order.createdAt, kind: 'order' as const, doc: order.number, note: order.studentName, debit: orderTotal(order), credit: 0 })),
		...payments.filter(payment => payment.branch === branch).map(payment => ({ date: payment.date, sort: `${payment.date}T23:59:59`, kind: 'payment' as const, doc: `To‘lov #${payment.id}`, note: payment.note, debit: 0, credit: payment.amount })),
	].sort((a, b) => a.sort.localeCompare(b.sort))
	let balance = 0
	return items.map(item => {
		balance += item.debit - item.credit
		return { date: item.date, kind: item.kind, doc: item.doc, note: item.note, debit: item.debit, credit: item.credit, balance }
	})
}

/** Mock rejim uchun: to'lovlar eskidan yangiga, avval ko'rsatilgan buyurtmaga taqsimlanadi. */
const idOf = (order: Order) => order.id ?? Number(order.number.match(/(\d+)$/)?.[1])

export function redistribute(orders: Order[], payments: PublisherPayment[]): Order[] {
	const next = orders.map(order => ({ ...order, paid: 0 }))
	const ordered = [...payments].sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))
	for (const payment of ordered) {
		let remaining = payment.amount
		const pool = next.filter(order => order.branch === payment.branch).sort((a, b) => a.createdAt.localeCompare(b.createdAt))
		const first = payment.orderId !== undefined ? pool.find(order => idOf(order) === payment.orderId) : undefined
		for (const order of first ? [first, ...pool.filter(item => item !== first)] : pool) {
			if (remaining <= 0) break
			const take = Math.min(remaining, Math.max(orderTotal(order) - (order.paid ?? 0), 0))
			order.paid = (order.paid ?? 0) + take
			remaining -= take
		}
	}
	return next
}

const csvCell = (value: string | number) => `"${String(value).replaceAll('"', '""')}"`

export function downloadCsv(filename: string, rows: (string | number)[][]) {
	const csv = `\uFEFF${rows.map(row => row.map(csvCell).join(';')).join('\r\n')}`
	const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
	const anchor = document.createElement('a')
	anchor.href = url
	anchor.download = filename
	anchor.click()
	URL.revokeObjectURL(url)
}

/** Bosib chiqarish oynasi (akt sverka). */
export function printStatement(branch: string, rows: StatementRow[], debt: number) {
	const win = window.open('', '_blank', 'width=900,height=700')
	if (!win) return
	const esc = (value: string) => value.replace(/[&<>]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[char] ?? char)
	win.document.write(`<!doctype html><html lang="uz"><head><meta charset="utf-8"><title>Akt sverka — ${esc(branch)}</title>
<style>body{font:13px Inter,Arial,sans-serif;color:#14161c;padding:28px}h1{font-size:20px;margin:0 0 4px}p{margin:0 0 16px;color:#6a6f7b}table{width:100%;border-collapse:collapse}th,td{padding:7px 8px;border-bottom:1px solid #e3e5ea;text-align:left}th{font-size:11px;text-transform:uppercase;color:#6a6f7b}td.n,th.n{text-align:right;font-variant-numeric:tabular-nums}tfoot td{font-weight:700;border-top:2px solid #14161c}</style></head><body>
<h1>Akt sverka: ${esc(branch)}</h1><p>Today Press bilan o‘zaro hisob-kitob · ${new Date().toLocaleDateString('uz-UZ')}</p>
<table><thead><tr><th>Sana</th><th>Hujjat</th><th>Izoh</th><th class="n">Hisob</th><th class="n">To‘lov</th><th class="n">Qoldiq</th></tr></thead><tbody>
${rows.map(row => `<tr><td>${row.date}</td><td>${esc(row.doc)}</td><td>${esc(row.note)}</td><td class="n">${row.debit ? formatSum(row.debit) : ''}</td><td class="n">${row.credit ? formatSum(row.credit) : ''}</td><td class="n">${formatSum(row.balance)}</td></tr>`).join('')}
</tbody><tfoot><tr><td colspan="5">${debt > 0 ? 'Qarz (Today → Press)' : debt < 0 ? 'Avans' : 'Qoldiq'}</td><td class="n">${formatSum(Math.abs(debt))} so‘m</td></tr></tfoot></table>
<script>window.onload=()=>window.print()</script></body></html>`)
	win.document.close()
}
