import { useState } from 'react'
import { BadgeCheck, Landmark, Undo2 } from 'lucide-react'

import { useBookflow } from '../useBookflow'
import { branchDebt, branchName, dueLabel, formatSum, overdueShipments, PAYMENT_STATE_LABEL, paymentState, shipmentTotal } from '../selectors'
import { Kpi, Money, PageHead, Pill } from '../ui'
import { fmtDate, PAYMENT_TONE, summarize } from '../format'

type Filter = 'open' | 'overdue' | 'paid'

export default function WarehousePayments() {
	const { state, now, actions, report } = useBookflow()
	const [filter, setFilter] = useState<Filter>('open')
	const [branch, setBranch] = useState('all')
	const [term, setTerm] = useState(String(state.paymentTermDays))
	const scoped = state.shipments.filter(item => branch === 'all' || item.branchId === branch)
	const open = scoped.filter(item => !item.paidAt).sort((a, b) => a.dueDate.localeCompare(b.dueDate))
	const overdue = overdueShipments(scoped, now).sort((a, b) => a.dueDate.localeCompare(b.dueDate))
	const paid = scoped.filter(item => item.paidAt).sort((a, b) => (b.paidAt ?? '').localeCompare(a.paidAt ?? ''))
	const shown = filter === 'open' ? open : filter === 'overdue' ? overdue : paid
	const sum = (list: typeof open) => list.reduce((total, item) => total + shipmentTotal(item), 0)

	return <div className="pub-view">
		<PageHead title="Filiallardan to‘lovlar" sub="Filial o‘quvchilardan yig‘ilgan pulni muddatigacha moliyachiga topshiradi. Pul tushganini tasdiqlab “To‘landi” bosing — qarz yopiladi.">
			<select className="pub-select" value={branch} onChange={event => setBranch(event.target.value)} aria-label="Filial bo‘yicha filtr"><option value="all">Barcha filiallar</option>{state.branches.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select>
		</PageHead>

		<section className="bf-kpis" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
			<Kpi hero label="JAMI QARZ" value={formatSum(sum(open))} unit="so‘m" icon={<Landmark size={16} />} foot={<>{open.length} ta yuborma</>} />
			<Kpi danger={overdue.length > 0} label="MUDDATI O‘TGAN" value={formatSum(sum(overdue))} unit="so‘m" icon={<Landmark size={16} />} foot={<>{overdue.length} ta yuborma kechikkan</>} />
			<Kpi label="TO‘LANGAN" value={formatSum(sum(paid))} unit="so‘m" icon={<BadgeCheck size={16} />} foot={<>{paid.length} ta yuborma yopilgan</>} />
		</section>

		<section className="pub-card">
			<header className="pub-card-head">
				<div><span className="pub-card-kicker">FILIALLAR KESIMIDA</span><h2 className="pub-card-title">Kim qancha qarz</h2></div>
				<form className="bf-actions" onSubmit={event => { event.preventDefault(); report(actions.setPaymentTermDays(Number(term)), 'Standart to‘lov muddati yangilandi.') }}>
					<label className="pub-field" style={{ gridTemplateColumns: 'auto 84px', alignItems: 'center' }}><span className="pub-field-label">Standart muddat (kun)</span><input type="number" min={1} max={120} value={term} onChange={event => setTerm(event.target.value)} /></label>
					<button type="submit" className="pub-btn is-ghost is-quiet">Saqlash</button>
				</form>
			</header>
			<div className="bf-list">
				{state.branches.map(item => {
					const late = overdueShipments(state.shipments, now, item.id)
					return <div className="bf-item" key={item.id}>
						<div className="bf-item-main"><strong>{item.name}</strong><small>{late.length ? `${late.length} ta yuborma muddatidan o‘tgan` : 'Kechikish yo‘q'}</small></div>
						<div className="bf-item-side"><span className="bf-amount" style={late.length ? { color: 'var(--bf-danger)' } : undefined}>{formatSum(branchDebt(state.shipments, item.id))}<small>so‘m</small></span></div>
					</div>
				})}
			</div>
		</section>

		<div className="bf-tabs" role="tablist">
			{([['open', 'To‘lanmagan', open.length], ['overdue', 'Muddati o‘tgan', overdue.length], ['paid', 'To‘langan', paid.length]] as const).map(([key, label, count]) => <button key={key} type="button" role="tab" aria-selected={filter === key} className={`bf-tab${filter === key ? ' is-active' : ''}`} onClick={() => setFilter(key)}>{label}<b>{count}</b></button>)}
		</div>

		<section className="pub-card">
			<div className="bf-list">
				{shown.map(item => {
					const status = paymentState(item, now)
					return <div className="bf-item" key={item.id}>
						<div className="bf-item-main">
							<strong>{branchName(state, item.branchId)} · {item.number} <Pill tone={PAYMENT_TONE[status]}>{PAYMENT_STATE_LABEL[status]}</Pill></strong>
							<small>{summarize(state, item.lines, 3)}</small>
							<small>Yuborilgan {fmtDate(item.shippedAt)} · {item.receivedAt ? 'filial qabul qilgan' : 'filial hali qabul qilmagan'}</small>
						</div>
						<div className="bf-item-side">
							<span className={`bf-due is-${status}`}>{item.paidAt ? `${fmtDate(item.paidAt)} to‘landi` : `${dueLabel(item, now)} · ${fmtDate(item.dueDate)}`}</span>
							<Money value={shipmentTotal(item)} />
							{item.paidAt
								? <button type="button" className="pub-btn is-ghost is-quiet" onClick={() => report(actions.setShipmentPaid(item.id, false), 'To‘lov belgisi bekor qilindi.')}><Undo2 size={14} /> Bekor qilish</button>
								: <button type="button" className="pub-btn is-quiet" onClick={() => report(actions.setShipmentPaid(item.id, true), `${item.number} to‘landi deb belgilandi.`)}><BadgeCheck size={14} /> To‘landi</button>}
						</div>
					</div>
				})}
				{shown.length === 0 && <div className="pub-empty">Bu bo‘limda yuborma yo‘q.</div>}
			</div>
		</section>
	</div>
}
