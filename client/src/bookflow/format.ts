import { formatCalendarDate } from '../publisher/orderStatus'
import { bookById } from './selectors'
import type { BookflowState, Line, PaymentState, RequestState } from './types'

export type Tone = 'neutral' | 'info' | 'warn' | 'danger' | 'ok'

export const REQUEST_TONE: Record<RequestState, Tone> = {
	new: 'info',
	ordered: 'warn',
	partial: 'warn',
	shipped: 'info',
	closed: 'ok',
	cancelled: 'neutral',
}

export const PAYMENT_TONE: Record<PaymentState, Tone> = {
	paid: 'ok',
	overdue: 'danger',
	due_soon: 'warn',
	open: 'neutral',
}

export const fmtDate = (iso: string) => formatCalendarDate(new Date(iso.length === 10 ? `${iso}T12:00:00` : iso))

export const fmtDateTime = (iso: string) => {
	const date = new Date(iso)
	return `${fmtDate(iso)}, ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}

export const valuesToLines = (values: Record<string, string>): Line[] =>
	Object.entries(values).map(([bookId, quantity]) => ({ bookId, quantity: Number(quantity) })).filter(line => line.quantity > 0)

/** "Matematika 7-sinf × 20, Fizika 9-sinf × 8 +2" */
export function summarize(state: BookflowState, lines: Line[], max = 2): string {
	const parts = lines.slice(0, max).map(line => `${bookById(state, line.bookId)?.title ?? '—'} × ${line.quantity}`)
	return parts.join(', ') + (lines.length > max ? ` +${lines.length - max}` : '')
}
