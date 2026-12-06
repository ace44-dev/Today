import { AlertTriangle, Check, Circle, CircleDot } from 'lucide-react'

import { Status } from '../../bookflow/track'
import { PAY_LABEL, PAY_TONE, daysLate, orderDue, payState } from '../accounting'
import { formatSum, orderTotal } from '../orderStatus'
import type { Order } from '../types'

const ICON = { paid: Check, partial: CircleDot, unpaid: Circle, overdue: AlertTriangle }

export function PayStatus({ order, now, term }: { order: Order; now: Date; term: number }) {
	const state = payState(order, now, term)
	return <Status tone={PAY_TONE[state]} icon={ICON[state]}>{PAY_LABEL[state]}</Status>
}

/** "120 000 / 300 000" va to'lov ulushi chizig'i. */
export function PayBar({ order, now, term }: { order: Order; now: Date; term: number }) {
	const total = orderTotal(order)
	const paid = Math.min(order.paid ?? 0, total)
	const late = orderDue(order) > 0 ? daysLate(order, now, term) : 0
	return <div className={`pp-paybar${late > 0 ? ' is-late' : ''}`}>
		<b>{formatSum(paid)} <small>/ {formatSum(total)}</small></b>
		<span><i style={{ width: `${total ? (paid / total) * 100 : 0}%` }} /></span>
		{late > 0 && <small>{late} kun kechikkan</small>}
	</div>
}
