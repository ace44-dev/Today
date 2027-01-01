import { useState } from 'react'
import { AlertTriangle, ArrowRight, Boxes, CheckCircle2, ClipboardList, Landmark, PackageCheck, Printer, Warehouse } from 'lucide-react'
import { Link } from 'react-router-dom'

import { useBookflow } from '../useBookflow'
import { branchDebt, branchName, dueLabel, formatSum, openPrintOrders, outstandingLines, overdueShipments, requestState, shipmentDue, shortageOf, stockOf, totalStock } from '../selectors'
import ReceiveModal from '../ReceiveModal'
import { WAREHOUSE, type PrintOrder } from '../types'
import { Kpi, PageHead } from '../ui'
import { StatusPill } from '../track'
import { fmtDate, summarize } from '../format'

export default function WarehouseDashboard() {
	const { state, now } = useBookflow()
	const [receiving, setReceiving] = useState<PrintOrder | null>(null)
	const base = (path: string) => (window.location.hostname.toLowerCase().startsWith('warehouse.') ? path : `/warehouse${path}`)
	const needsAction = state.requests.filter(item => ['new', 'partial'].includes(requestState(item, state)))
	const toReceive = state.printOrders.filter(order => order.status === 'delivered' && !order.receivedAt)
	const overdue = overdueShipments(state.shipments, now)
	const debt = branchDebt(state.shipments, null)
	const shortRequests = needsAction.filter(item => outstandingLines(item, state.shipments).some(line => stockOf(state, WAREHOUSE, line.bookId) < line.quantity))
	const shorted = state.shipments.filter(ship => shortageOf(ship) > 0 && !state.requests.find(request => request.id === ship.requestId && (request.cancelled || outstandingLines(request, state.shipments).length === 0)))
	const todo = toReceive.length + overdue.length + needsAction.length + shorted.length

	const perBranch = state.branches.map(branch => ({
		branch,
		debt: branchDebt(state.shipments, branch.id),
		overdue: overdueShipments(state.shipments, now, branch.id),
		stock: totalStock(state, branch.id),
	}))

	return <div className="bf-view">
		<PageHead icon={Warehouse} title="Markaziy ombor" />


		<section className="bf-kpis" aria-label="Ombor körsatkiçlari">
			<Kpi hero label="FILIALLARDAN QARZ" value={formatSum(debt)} unit="söm" icon={<Landmark size={14} />} foot={<>{overdue.length} ta jönatma muddatidan ötgan</>} />
			<Kpi label="KUTILAYOTGAN SÖROV" value={needsAction.length} unit="ta" icon={<ClipboardList size={14} />} foot={<>{shortRequests.length} tasida kitob yetmaydi</>} />
			<Kpi label="NAŞRIYOTDA" value={openPrintOrders(state.printOrders).length} unit="ta" icon={<Printer size={14} />} foot={<Link to={base('/print-orders')}>{toReceive.length} ta qabulga tayyor <ArrowRight size={11} /></Link>} />
			<Kpi label="OMBORDAGI KITOB" value={totalStock(state, WAREHOUSE)} unit="dona" icon={<Boxes size={14} />} foot={<Link to={base('/stock')}>Ombor va filiallar <ArrowRight size={11} /></Link>} />
		</section>

		<div className="bf-two">
			<section className="bf-panel">
				<header className="bf-panel-head"><h2>Filial sörovlari</h2><Link className="bf-link" to={base('/requests')}>Hammasi <ArrowRight size={11} /></Link></header>
				<div className="bf-table-wrap">
					<table className="bf-data-table is-flush">
						<thead><tr><th>Filial</th><th>Sörov</th><th>Holat</th><th>Sana</th></tr></thead>
						<tbody>{state.requests.filter(item => requestState(item, state) !== 'cancelled').slice(0, 6).map(item => {
							const status = requestState(item, state)
							return <tr key={item.id}>
								<td><span className="bf-strong">{branchName(state, item.branchId)}</span></td>
								<td><Link className="bf-id" to={base('/requests')}>{item.number}</Link></td>
								<td><StatusPill status={status} /></td>
								<td className="bf-nowrap">{fmtDate(item.createdAt)}</td>
							</tr>
						})}</tbody>
					</table>
					{state.requests.length === 0 && <div className="bf-empty">Sörovlar hali yöq.</div>}
				</div>
			</section>

			<section className="bf-panel" aria-label="Diqqat talab qiladi">
				<header className="bf-panel-head"><h2>Diqqat talab qiladi</h2>{todo > 0 && <span className="bf-count">{todo}</span>}</header>
				<div className="bf-todo">
					{toReceive.map(order => <div key={order.id} className="bf-todo-item is-warn">
						<i><PackageCheck size={13} /></i>
						<p><strong>{order.number}</strong> naşriyotdan yetkazildi<small>{summarize(state, order.lines, 2)}</small></p>
						<button type="button" className="bf-btn is-dark is-quiet" onClick={() => setReceiving(order)}>Qabul qildim</button>
					</div>)}
					{shorted.map(ship => <div key={ship.id} className="bf-todo-item is-danger">
						<i><AlertTriangle size={13} /></i>
						<p><strong>{branchName(state, ship.branchId)}</strong> · {ship.number}: {shortageOf(ship)} dona kam keldi<small>{ship.receiveNote || 'Sabab yozilmagan'}</small></p>
						<Link className="bf-btn is-ghost is-quiet" to={base('/requests')}>Sörovlar</Link>
					</div>)}
					{overdue.map(item => <div key={item.id} className="bf-todo-item is-danger">
						<i><AlertTriangle size={13} /></i>
						<p><strong>{branchName(state, item.branchId)}</strong> · {item.number} tölovi keçikkan<small>{formatSum(shipmentDue(item))} söm · {dueLabel(item, now)}</small></p>
						<Link className="bf-btn is-ghost is-quiet" to={base('/payments')}>Tölovlar</Link>
					</div>)}
					{needsAction.map(item => <div key={item.id} className="bf-todo-item">
						<i><ClipboardList size={13} /></i>
						{requestState(item, state) === 'partial'
							? <p><strong>{branchName(state, item.branchId)}</strong> · {item.number}: yana {outstandingLines(item, state.shipments).reduce((sum, line) => sum + line.quantity, 0)} dona yuboriş kerak<small>{summarize(state, outstandingLines(item, state.shipments), 2)}</small></p>
							: <p><strong>{branchName(state, item.branchId)}</strong> · {item.number} körib çiqilmagan<small>{summarize(state, item.lines, 2)}</small></p>}
						<Link className="bf-btn is-ghost is-quiet" to={base('/requests')}>Köriş</Link>
					</div>)}
					{todo === 0 && <div className="bf-empty is-ok"><CheckCircle2 size={18} />Hammasi joyida: kutilayotgan iş yöq.</div>}
				</div>
			</section>
		</div>

		<section className="bf-panel">
			<header className="bf-panel-head"><h2>Filiallar kesimida</h2><Link className="bf-link" to={base('/payments')}>Tölovlar <ArrowRight size={11} /></Link></header>
			<div className="bf-table-wrap">
				<table className="bf-data-table is-flush">
					<thead><tr><th>Filial</th><th className="is-num">Filialda kitob</th><th className="is-num">Qarz</th><th>Holat</th></tr></thead>
					<tbody>{perBranch.map(item => <tr key={item.branch.id}>
						<td><span className="bf-strong">{item.branch.name}</span></td>
						<td className="is-num"><b>{item.stock}</b> <small className="bf-faint">dona</small></td>
						<td className="is-num bf-nowrap"><b>{formatSum(item.debt)}</b> <small className="bf-faint">söm</small></td>
						<td>{item.overdue.length ? <span className="bf-tag is-danger"><AlertTriangle size={10} />{item.overdue.length} ta keçikkan</span> : <span className="bf-faint">Keçikiş yöq</span>}</td>
					</tr>)}</tbody>
				</table>
			</div>
		</section>
		{receiving && <ReceiveModal kind="print" source={receiving} onClose={() => setReceiving(null)} />}
	</div>
}
