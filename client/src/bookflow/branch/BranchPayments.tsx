import { useState } from 'react'
import { AlertTriangle, CheckCircle2, CircleDollarSign, Clock, Landmark } from 'lucide-react'

import { useBookflow } from '../useBookflow'
import { branchDebt, dueLabel, formatSum, overdueShipments, PAYMENT_STATE_LABEL, paymentState, shipmentTotal } from '../selectors'
import { Kpi, PageHead } from '../ui'
import { LineTabs, SortTh } from '../controls'
import { useSort } from '../hooks'
import { fmtDate, summarize } from '../format'
import type { PaymentState } from '../types'

type Tab = 'open' | 'paid'

const PAY_ICON: Record<PaymentState, typeof Clock> = { paid: CheckCircle2, overdue: AlertTriangle, due_soon: Clock, open: Clock }
const PAY_TONE: Record<PaymentState, string> = { paid: 'ok', overdue: 'danger', due_soon: 'warn', open: 'neutral' }

export default function BranchPayments() {
	const { state, branchId, now } = useBookflow()
	const [tab, setTab] = useState<Tab>('open')
	const mine = state.shipments.filter(item => item.branchId === branchId)
	const open = mine.filter(item => !item.paidAt)
	const paid = mine.filter(item => item.paidAt)
	const overdue = overdueShipments(mine, now)
	const { sorted: shown, sort, toggle } = useSort(tab === 'open' ? open : paid, {
		number: item => item.number,
		shipped: item => new Date(item.shippedAt).getTime(),
		due: item => item.dueDate,
		total: item => shipmentTotal(item),
	}, tab === 'open' ? { key: 'due', dir: 'asc' } : { key: 'shipped', dir: 'desc' })

	return <div className="bf-view">
		<PageHead title="To‘lovlar va muddatlar" sub="O‘quvchilardan yig‘ilgan pul muddatigacha moliyachiga topshiriladi; ombor mudiri tasdiqlagach “To‘langan” bo‘ladi." />

		<section className="bf-kpis is-three" aria-label="To‘lov ko‘rsatkichlari">
			<Kpi hero label="JAMI QARZ" value={formatSum(branchDebt(mine, branchId))} unit="so‘m" icon={<CircleDollarSign size={14} />} foot={<>{open.length} ta yuborma to‘lanmagan</>} />
			<Kpi danger={overdue.length > 0} label="MUDDATI O‘TGAN" value={formatSum(overdue.reduce((sum, item) => sum + shipmentTotal(item), 0))} unit="so‘m" icon={<AlertTriangle size={14} />} foot={<>{overdue.length} ta yuborma kechikkan</>} />
			<Kpi label="TO‘LANGAN" value={formatSum(paid.reduce((sum, item) => sum + shipmentTotal(item), 0))} unit="so‘m" icon={<Landmark size={14} />} foot={<>{paid.length} ta yuborma yopilgan</>} />
		</section>

		<LineTabs value={tab} onChange={setTab} tabs={[
			{ key: 'open', label: 'To‘lanmagan', icon: Clock, count: open.length },
			{ key: 'paid', label: 'To‘langan', icon: CheckCircle2, count: paid.length },
		]} />

		<div className="bf-table-wrap">
			<table className="bf-data-table">
				<thead><tr>
					<SortTh id="number" label="Yuborma" sort={sort} onSort={toggle} />
					<th>Kitoblar</th>
					<SortTh id="shipped" label="Yuborilgan" sort={sort} onSort={toggle} />
					<th>Qabul</th>
					<SortTh id="due" label="Muddat" sort={sort} onSort={toggle} />
					<th>Holat</th>
					<SortTh id="total" label="Summa" sort={sort} onSort={toggle} className="is-num" />
				</tr></thead>
				<tbody>{shown.map(item => {
					const status = paymentState(item, now)
					const Icon = PAY_ICON[status]
					return <tr key={item.id}>
						<td><span className="bf-id">{item.number}</span></td>
						<td className="bf-cell-books" title={summarize(state, item.lines, 10)}>{summarize(state, item.lines, 2)}</td>
						<td className="bf-nowrap">{fmtDate(item.shippedAt)}</td>
						<td className="bf-nowrap">{item.receivedAt ? fmtDate(item.receivedAt) : <span className="bf-faint">Kutilmoqda</span>}</td>
						<td className="bf-nowrap"><span className={`bf-due is-${status}`}>{item.paidAt ? `${fmtDate(item.paidAt)} to‘landi` : `${fmtDate(item.dueDate)} · ${dueLabel(item, now)}`}</span></td>
						<td><span className={`bf-status is-${PAY_TONE[status]}`}><i className={`bf-sicon is-${PAY_TONE[status]}`}><Icon size={10} strokeWidth={3} /></i>{PAYMENT_STATE_LABEL[status]}</span></td>
						<td className="is-num bf-nowrap"><b>{formatSum(shipmentTotal(item))}</b> <small className="bf-faint">so‘m</small></td>
					</tr>
				})}</tbody>
			</table>
			{shown.length === 0 && <div className="bf-empty">{tab === 'open' ? 'Qarz yo‘q: hamma narsa to‘langan.' : 'Hali to‘langan yuborma yo‘q.'}</div>}
		</div>
		<footer className="bf-tablefoot"><span>{shown.length} ta yuborma</span><span>Jami {formatSum(shown.reduce((sum, item) => sum + shipmentTotal(item), 0))} so‘m</span></footer>
	</div>
}
