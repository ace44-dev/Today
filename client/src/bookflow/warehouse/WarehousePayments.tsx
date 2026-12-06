import { useState } from 'react'
import { AlertTriangle, BadgeCheck, CheckCircle2, CircleDollarSign, Clock, Landmark, Layers, Store, Undo2 } from 'lucide-react'

import { useBookflow } from '../useBookflow'
import { branchDebt, branchName, dueLabel, formatSum, overdueShipments, PAYMENT_STATE_LABEL, paymentState, shipmentTotal } from '../selectors'
import type { PaymentState } from '../types'
import { Kpi, PageHead } from '../ui'
import { LineTabs, RowMenu, SelectCtl, SortTh } from '../controls'
import { useSort } from '../hooks'
import { fmtDate, summarize } from '../format'

type Tab = 'open' | 'overdue' | 'paid'

const PAY_ICON: Record<PaymentState, typeof Clock> = { paid: CheckCircle2, overdue: AlertTriangle, due_soon: Clock, open: Clock }
const PAY_TONE: Record<PaymentState, string> = { paid: 'ok', overdue: 'danger', due_soon: 'warn', open: 'neutral' }

export default function WarehousePayments() {
	const { state, now, actions, report } = useBookflow()
	const [tab, setTab] = useState<Tab>('open')
	const [branch, setBranch] = useState('all')
	const [term, setTerm] = useState(String(state.paymentTermDays))
	const scoped = state.shipments.filter(item => branch === 'all' || item.branchId === branch)
	const open = scoped.filter(item => !item.paidAt)
	const overdue = overdueShipments(scoped, now)
	const paid = scoped.filter(item => item.paidAt)
	const sum = (list: typeof open) => list.reduce((total, item) => total + shipmentTotal(item), 0)
	const { sorted: shown, sort, toggle } = useSort(tab === 'open' ? open : tab === 'overdue' ? overdue : paid, {
		branch: item => branchName(state, item.branchId),
		number: item => item.number,
		shipped: item => new Date(item.shippedAt).getTime(),
		due: item => item.dueDate,
		total: item => shipmentTotal(item),
	}, tab === 'paid' ? { key: 'shipped', dir: 'desc' } : { key: 'due', dir: 'asc' })

	return <div className="bf-view">
		<PageHead title="Filiallardan to‘lovlar" sub="Pul tushganini tasdiqlab “To‘landi” bosing: qarz yopiladi.">
			<SelectCtl icon={Store} label="Filial bo‘yicha filtr" value={branch} onChange={setBranch} options={[{ value: 'all', label: 'Barcha filiallar' }, ...state.branches.map(item => ({ value: item.id, label: item.name }))]} />
		</PageHead>

		<section className="bf-kpis is-three" aria-label="To‘lov ko‘rsatkichlari">
			<Kpi hero label="JAMI QARZ" value={formatSum(sum(open))} unit="so‘m" icon={<CircleDollarSign size={14} />} foot={<>{open.length} ta yuborma to‘lanmagan</>} />
			<Kpi danger={overdue.length > 0} label="MUDDATI O‘TGAN" value={formatSum(sum(overdue))} unit="so‘m" icon={<AlertTriangle size={14} />} foot={<>{overdue.length} ta yuborma kechikkan</>} />
			<Kpi label="TO‘LANGAN" value={formatSum(sum(paid))} unit="so‘m" icon={<Landmark size={14} />} foot={<>{paid.length} ta yuborma yopilgan</>} />
		</section>

		<div className="bf-two is-even">
			<section className="bf-panel">
				<header className="bf-panel-head"><h2>Filiallar kesimida</h2></header>
				<div className="bf-table-wrap">
					<table className="bf-data-table is-flush">
						<thead><tr><th>Filial</th><th>Qarz</th><th>Kechikkan</th></tr></thead>
						<tbody>{state.branches.map(item => {
							const late = overdueShipments(state.shipments, now, item.id)
							return <tr key={item.id}>
								<td><span className="bf-strong">{item.name}</span></td>
								<td className="bf-nowrap"><b>{formatSum(branchDebt(state.shipments, item.id))}</b> <small className="bf-faint">so‘m</small></td>
								<td>{late.length ? <span className="bf-tag is-danger"><AlertTriangle size={10} />{late.length} ta</span> : <span className="bf-faint">Yo‘q</span>}</td>
							</tr>
						})}</tbody>
					</table>
				</div>
			</section>
			<section className="bf-panel">
				<header className="bf-panel-head"><h2>To‘lov muddati</h2></header>
				<form className="bf-term" onSubmit={event => { event.preventDefault(); report(actions.setPaymentTermDays(Number(term)), 'Standart to‘lov muddati yangilandi.') }}>
					<p className="bf-note">Kitob yuborilganda filialga beriladigan standart muddat. Har bir yuborishda uni o‘zgartirish mumkin.</p>
					<label className="bf-field"><span className="bf-field-label">Standart muddat (kun)</span><input type="number" min={1} max={120} value={term} onChange={event => setTerm(event.target.value)} /></label>
					<button type="submit" className="bf-btn is-dark is-quiet" disabled={Number(term) === state.paymentTermDays}>Saqlash</button>
				</form>
			</section>
		</div>

		<LineTabs value={tab} onChange={setTab} tabs={[
			{ key: 'open', label: 'To‘lanmagan', icon: Layers, count: open.length },
			{ key: 'overdue', label: 'Muddati o‘tgan', icon: AlertTriangle, count: overdue.length },
			{ key: 'paid', label: 'To‘langan', icon: CheckCircle2, count: paid.length },
		]} />

		<div className="bf-table-wrap">
			<table className="bf-data-table is-dense">
				<thead><tr>
					<SortTh id="branch" label="Filial" sort={sort} onSort={toggle} />
					<SortTh id="number" label="Yuborma" sort={sort} onSort={toggle} />
					<th>Kitoblar</th>
					<SortTh id="shipped" label="Yuborilgan" sort={sort} onSort={toggle} />
					<SortTh id="due" label="Muddat" sort={sort} onSort={toggle} />
					<th>Holat</th>
					<SortTh id="total" label="Summa" sort={sort} onSort={toggle} className="is-num" />
					<th className="bf-col-act"><span className="bf-sr">Amallar</span></th>
				</tr></thead>
				<tbody>{shown.map(item => {
					const status = paymentState(item, now)
					const Icon = PAY_ICON[status]
					return <tr key={item.id}>
						<td><span className="bf-strong">{branchName(state, item.branchId)}</span></td>
						<td><span className="bf-id">{item.number}</span></td>
						<td className="bf-cell-books" title={summarize(state, item.lines, 10)}>{summarize(state, item.lines, 1)}</td>
						<td className="bf-nowrap">{fmtDate(item.shippedAt)}{!item.receivedAt && <span className="bf-tag is-warn" title="Filial hali qabul qilmagan">Yo‘lda</span>}</td>
						<td className="bf-nowrap"><span className={`bf-due is-${status}`}>{item.paidAt ? `${fmtDate(item.paidAt)} to‘landi` : `${fmtDate(item.dueDate)} · ${dueLabel(item, now)}`}</span></td>
						<td><span className={`bf-status is-${PAY_TONE[status]}`}><i className={`bf-sicon is-${PAY_TONE[status]}`}><Icon size={10} strokeWidth={3} /></i>{PAYMENT_STATE_LABEL[status]}</span></td>
						<td className="is-num bf-nowrap"><b>{formatSum(shipmentTotal(item))}</b> <small className="bf-faint">so‘m</small></td>
						<td className="bf-col-act"><div className="bf-row-actions">
							{item.paidAt
								? <RowMenu items={[{ label: 'To‘lovni bekor qilish', icon: Undo2, danger: true, onClick: () => report(actions.setShipmentPaid(item.id, false), 'To‘lov belgisi bekor qilindi.') }]} />
								: <button type="button" className="bf-btn is-dark is-quiet" onClick={() => report(actions.setShipmentPaid(item.id, true), `${item.number} to‘landi deb belgilandi.`)}><BadgeCheck size={12} /> To‘landi</button>}
						</div></td>
					</tr>
				})}</tbody>
			</table>
			{shown.length === 0 && <div className="bf-empty">Bu bo‘limda yuborma yo‘q.</div>}
		</div>
		<footer className="bf-tablefoot"><span>{shown.length} ta yuborma</span><span>Jami {formatSum(sum(shown))} so‘m</span></footer>
	</div>
}
