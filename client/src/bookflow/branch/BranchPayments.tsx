import { useState } from 'react'
import { AlertTriangle, CalendarClock, CheckCircle2, CircleDollarSign, Clock, ReceiptText } from 'lucide-react'

import { useBookflow } from '../useBookflow'
import { branchDebt, dueLabel, formatSum, handedOverTotal, overdueShipments, paymentState, shipmentDue, shipmentTotal } from '../selectors'
import { Kpi, MoneyFlow, PageHead } from '../ui'
import { LineTabs, SortTh } from '../controls'
import { useSort } from '../hooks'
import { fmtDate, summarize } from '../format'

type Tab = 'open' | 'paid'

export default function BranchPayments() {
	const { state, branchId, now } = useBookflow()
	const [tab, setTab] = useState<Tab>('open')
	const mine = state.shipments.filter(item => item.branchId === branchId)
	const open = mine.filter(item => !item.paidAt)
	const paid = mine.filter(item => item.paidAt)
	const myPayments = state.payments.filter(item => item.branchId === branchId)
	const overdue = overdueShipments(mine, now)
	const next = [...open].sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0]
	const { sorted: shown, sort, toggle } = useSort(tab === 'open' ? open : paid, {
		number: item => item.number,
		shipped: item => new Date(item.shippedAt).getTime(),
		due: item => item.dueDate,
		total: item => (item.paidAt ? shipmentTotal(item) : shipmentDue(item)),
	}, tab === 'open' ? { key: 'due', dir: 'asc' } : { key: 'shipped', dir: 'desc' })

	return <div className="bf-view">
		<PageHead icon={ReceiptText} title="Omborga tölov" />
		<MoneyFlow step={1} text="Öquvçilardan yiğgan kitob pulini omborga topşirasiz. Har jönatmaning tölov muddati bor." />

		<div className="bf-two">
			<section className="bf-panel">
				<header className="bf-panel-head"><h2>Omborga topşirilgan pullar</h2><span className="bf-faint">Jami <b>{formatSum(handedOverTotal(state.payments, branchId))}</b> söm</span></header>
				<div className="bf-table-wrap bf-scroll">
					<table className="bf-data-table is-flush is-fixed">
						<colgroup><col style={{ width: '26%' }} /><col style={{ width: '44%' }} /><col style={{ width: '30%' }} /></colgroup>
						<thead><tr><th>Sana</th><th>Izoh</th><th className="is-num">Summa</th></tr></thead>
						<tbody>{myPayments.map(item => <tr key={item.id}>
							<td className="bf-nowrap">{fmtDate(item.paidOn)}</td>
							<td className="bf-cell-books">{item.note || '—'}</td>
							<td className="is-num bf-nowrap"><b>{formatSum(item.amount)}</b> <small className="bf-faint">söm</small></td>
						</tr>)}</tbody>
					</table>
					{myPayments.length === 0 && <div className="bf-empty">Hali pul topşirilmagan.</div>}
				</div>
			</section>
			<div className="bf-kpi-stack" aria-label="Qarz körsatkiçlari">
				<Kpi hero label="JAMI QARZ" value={formatSum(branchDebt(mine, branchId))} unit="söm" icon={<CircleDollarSign size={14} />} foot={<>{open.length} ta jönatma tölanmagan</>} />
				{overdue.length > 0 || !next
					? <Kpi danger={overdue.length > 0} label="MUDDATI ÖTGAN" value={formatSum(overdue.reduce((sum, item) => sum + shipmentDue(item), 0))} unit="söm" icon={<AlertTriangle size={14} />} foot={<>{overdue.length} ta jönatma keçikkan</>} />
					: <Kpi label="ENG YAQIN MUDDAT" value={fmtDate(next.dueDate)} icon={<CalendarClock size={14} />} foot={<>{dueLabel(next, now)} · {formatSum(shipmentDue(next))} söm</>} />}
			</div>
		</div>

		<LineTabs value={tab} onChange={setTab} tabs={[
			{ key: 'open', label: 'Tölanmagan', icon: Clock, count: open.length },
			{ key: 'paid', label: 'Tölangan', icon: CheckCircle2, count: paid.length },
		]} />

		<div className="bf-table-wrap">
			<table className="bf-data-table">
				<thead><tr>
					<SortTh id="number" label="Jönatma" sort={sort} onSort={toggle} />
					<th>Kitoblar</th>
					<SortTh id="shipped" label="Yuborilgan" sort={sort} onSort={toggle} />
					<SortTh id="due" label={tab === 'open' ? 'Muddat' : 'Tölangan'} sort={sort} onSort={toggle} />
					<SortTh id="total" label={tab === 'open' ? 'Qoldiq' : 'Summa'} sort={sort} onSort={toggle} className="is-num" />
				</tr></thead>
				<tbody>{shown.map(item => {
					const status = paymentState(item, now)
					const partial = !item.paidAt && item.paidAmount > 0
					return <tr key={item.id}>
						<td><span className="bf-id">{item.number}</span></td>
						<td className="bf-cell-books" title={summarize(state, item.lines, 10)}>{summarize(state, item.lines, 2)}</td>
						<td className="bf-nowrap">{fmtDate(item.shippedAt)}{!item.receivedAt && <span className="bf-tag is-warn" title="Siz hali qabul qilmagansiz">Qabul kutilmoqda</span>}</td>
						<td className="bf-nowrap"><span className={`bf-due is-${status}`}>{item.paidAt ? fmtDate(item.paidAt) : `${fmtDate(item.dueDate)} · ${dueLabel(item, now)}`}</span></td>
						<td className="is-num bf-nowrap"><b>{formatSum(partial ? shipmentDue(item) : shipmentTotal(item))}</b> <small className="bf-faint">söm</small>{partial && <small className="bf-sub">{formatSum(shipmentTotal(item))} dan {formatSum(item.paidAmount)} tölangan</small>}</td>
					</tr>
				})}</tbody>
			</table>
			{shown.length === 0 && <div className="bf-empty">{tab === 'open' ? 'Qarz yöq: hamma narsa tölangan.' : 'Hali tölangan jönatma yöq.'}</div>}
		</div>
	</div>
}
