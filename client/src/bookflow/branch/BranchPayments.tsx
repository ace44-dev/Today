import { useState } from 'react'
import { Landmark } from 'lucide-react'

import { useBookflow } from '../useBookflow'
import { branchDebt, dueLabel, formatSum, overdueShipments, PAYMENT_STATE_LABEL, paymentState, shipmentTotal } from '../selectors'
import { Kpi, Money, PageHead, Pill } from '../ui'
import { fmtDate, PAYMENT_TONE, summarize } from '../format'

type Filter = 'open' | 'paid'

export default function BranchPayments() {
	const { state, branchId, now } = useBookflow()
	const [filter, setFilter] = useState<Filter>('open')
	const mine = state.shipments.filter(item => item.branchId === branchId)
	const open = mine.filter(item => !item.paidAt).sort((a, b) => a.dueDate.localeCompare(b.dueDate))
	const paid = mine.filter(item => item.paidAt).sort((a, b) => (b.paidAt ?? '').localeCompare(a.paidAt ?? ''))
	const overdue = overdueShipments(mine, now)
	const shown = filter === 'open' ? open : paid

	return <div className="pub-view">
		<PageHead title="To‘lovlar va muddatlar" sub="Olingan kitoblar puli o‘quvchilardan yig‘ilib, muddatigacha moliyachiga topshiriladi. Ombor mudiri qabul qilgach, holat “To‘langan”ga o‘tadi." />

		<section className="bf-kpis" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
			<Kpi hero label="JAMI QARZ" value={formatSum(branchDebt(mine, branchId))} unit="so‘m" icon={<Landmark size={16} />} foot={<>{open.length} ta yuborma</>} />
			<Kpi danger={overdue.length > 0} label="MUDDATI O‘TGAN" value={formatSum(overdue.reduce((sum, item) => sum + shipmentTotal(item), 0))} unit="so‘m" icon={<Landmark size={16} />} foot={<>{overdue.length} ta yuborma kechikkan</>} />
			<Kpi label="TO‘LANGAN" value={formatSum(paid.reduce((sum, item) => sum + shipmentTotal(item), 0))} unit="so‘m" icon={<Landmark size={16} />} foot={<>{paid.length} ta yuborma yopilgan</>} />
		</section>

		<div className="bf-tabs" role="tablist">
			<button type="button" role="tab" aria-selected={filter === 'open'} className={`bf-tab${filter === 'open' ? ' is-active' : ''}`} onClick={() => setFilter('open')}>To‘lanmagan<b>{open.length}</b></button>
			<button type="button" role="tab" aria-selected={filter === 'paid'} className={`bf-tab${filter === 'paid' ? ' is-active' : ''}`} onClick={() => setFilter('paid')}>To‘langan<b>{paid.length}</b></button>
		</div>

		<section className="pub-card">
			<div className="bf-list">
				{shown.map(item => {
					const status = paymentState(item, now)
					return <div className="bf-item" key={item.id}>
						<div className="bf-item-main">
							<strong>{item.number} <Pill tone={PAYMENT_TONE[status]}>{PAYMENT_STATE_LABEL[status]}</Pill></strong>
							<small>{summarize(state, item.lines, 3)}</small>
							<small>Yuborilgan: {fmtDate(item.shippedAt)} · {item.receivedAt ? `qabul qilingan ${fmtDate(item.receivedAt)}` : 'hali qabul qilinmagan'}</small>
						</div>
						<div className="bf-item-side">
							<span className={`bf-due is-${status}`}>{item.paidAt ? `${fmtDate(item.paidAt)} to‘landi` : `${dueLabel(item, now)} · ${fmtDate(item.dueDate)}`}</span>
							<Money value={shipmentTotal(item)} />
						</div>
					</div>
				})}
				{shown.length === 0 && <div className="pub-empty">{filter === 'open' ? 'Qarz yo‘q — hamma narsa to‘langan.' : 'Hali to‘langan yuborma yo‘q.'}</div>}
			</div>
		</section>
	</div>
}
