import { useState } from 'react'
import { AlertTriangle, ArrowRight, BookOpen, Store, CheckCircle2, CircleDollarSign, ClipboardList, PackageCheck, Plus, Timer } from 'lucide-react'
import { Link } from 'react-router-dom'

import { useBookflow } from '../useBookflow'
import { branchDebt, dueLabel, formatSum, overdueShipments, paymentState, requestState, shipmentDue, totalStock } from '../selectors'
import ReceiveModal from '../ReceiveModal'
import type { Shipment } from '../types'
import { BookJourney, Kpi, PageHead } from '../ui'
import { RequestTrack, StatusPill } from '../track'
import { trackSteps } from '../trackSteps'
import { fmtDate, summarize } from '../format'

export default function BranchDashboard() {
	const { state, branchId, now } = useBookflow()
	const [receiving, setReceiving] = useState<Shipment | null>(null)
	const branch = state.branches.find(item => item.id === branchId)
	const shipments = state.shipments.filter(item => item.branchId === branchId)
	const requests = state.requests.filter(item => item.branchId === branchId)
	const debt = branchDebt(shipments, branchId)
	const overdue = overdueShipments(shipments, now)
	const overdueSum = overdue.reduce((sum, item) => sum + shipmentDue(item), 0)
	const toReceive = shipments.filter(item => !item.receivedAt)
	const dueSoon = shipments.filter(item => paymentState(item, now) === 'due_soon')
	const active = requests.filter(item => !['closed', 'cancelled'].includes(requestState(item, state)))
	const base = (path: string) => (window.location.hostname.toLowerCase().startsWith('branch.') ? path : `/branch${path}`)
	const nothing = overdue.length + toReceive.length + dueSoon.length === 0

	return <div className="bf-view">
		<PageHead icon={Store} title={/filial/i.test(branch?.name ?? '') ? branch!.name : `${branch?.name ?? 'Filial'} filiali`}>
			<Link className="bf-btn" to={base('/requests')}><Plus size={14} /> Kitob söraş</Link>
		</PageHead>

		<BookJourney role="branch" links={{ 1: base('/requests'), 4: base('/sales') }} />

		<section className="bf-kpis" aria-label="Filial körsatkiçlari">
			<Kpi hero label="JORIY QARZ" value={formatSum(debt)} unit="söm" icon={<CircleDollarSign size={14} />} foot={<>{shipments.filter(item => !item.paidAt).length} ta jönatma tölanmagan</>} />
			<Kpi danger={overdue.length > 0} label="MUDDATI ÖTGAN" value={overdue.length} unit="ta" icon={<AlertTriangle size={14} />} foot={overdue.length ? <>{formatSum(overdueSum)} söm keçikkan</> : <>Keçikiş yöq</>} />
			<Kpi label="FAOL SÖROVLAR" value={active.length} unit="ta" icon={<ClipboardList size={14} />} foot={<Link to={base('/requests')}>{toReceive.length} ta jönatma qabulni kutmoqda <ArrowRight size={11} /></Link>} />
			<Kpi label="FILIALDAGI KITOB" value={totalStock(state, branchId)} unit="dona" icon={<BookOpen size={14} />} foot={<Link to={base('/stock')}>Mavjud kitoblar <ArrowRight size={11} /></Link>} />
		</section>

		<div className="bf-two">
			<section className="bf-panel">
				<header className="bf-panel-head"><h2>Oxirgi sörovlar</h2><Link className="bf-link" to={base('/requests')}>Hammasi <ArrowRight size={11} /></Link></header>
				<div className="bf-table-wrap">
					<table className="bf-data-table is-flush">
						<thead><tr><th>Sörov</th><th>Jarayon</th><th>Holat</th><th>Kitoblar</th><th>Sana</th></tr></thead>
						<tbody>{requests.slice(0, 6).map(item => {
							const status = requestState(item, state)
							return <tr key={item.id}>
								<td><Link className="bf-id" to={base('/requests')}>{item.number}</Link></td>
								<td><RequestTrack steps={trackSteps(item, state, status)} /></td>
								<td><StatusPill status={status} /></td>
								<td className="bf-cell-books" title={summarize(state, item.lines, 10)}>{summarize(state, item.lines, 1)}</td>
								<td className="bf-nowrap">{fmtDate(item.createdAt)}</td>
							</tr>
						})}</tbody>
					</table>
					{requests.length === 0 && <div className="bf-empty">Hali sörov yuborilmagan.</div>}
				</div>
			</section>

			<section className="bf-panel" aria-label="Diqqat talab qiladi">
				<header className="bf-panel-head"><h2>Diqqat talab qiladi</h2>{!nothing && <span className="bf-count">{overdue.length + toReceive.length + dueSoon.length}</span>}</header>
				<div className="bf-todo">
					{overdue.map(item => <div key={item.id} className="bf-todo-item is-danger">
						<i><AlertTriangle size={13} /></i>
						<p><strong>{item.number}</strong> tölov muddati ötgan<small>{formatSum(shipmentDue(item))} söm · {dueLabel(item, now)}</small></p>
						<Link className="bf-btn is-ghost is-quiet" to={base('/payments')}>Tölovlar</Link>
					</div>)}
					{toReceive.map(item => <div key={item.id} className="bf-todo-item is-warn">
						<i><PackageCheck size={13} /></i>
						<p><strong>{item.number}</strong> yuborildi: sanab qabul qiling<small>{summarize(state, item.lines, 2)}</small></p>
						<button type="button" className="bf-btn is-dark is-quiet" onClick={() => setReceiving(item)}>Qabul qildim</button>
					</div>)}
					{dueSoon.map(item => <div key={item.id} className="bf-todo-item is-warn">
						<i><Timer size={13} /></i>
						<p><strong>{item.number}</strong> tölov muddati yaqin<small>{formatSum(shipmentDue(item))} söm · {dueLabel(item, now)}</small></p>
						<Link className="bf-btn is-ghost is-quiet" to={base('/payments')}>Tölovlar</Link>
					</div>)}
					{nothing && <div className="bf-empty is-ok"><CheckCircle2 size={18} />Hammasi joyida: kutilayotgan iş yöq.</div>}
				</div>
			</section>
		</div>
		{receiving && <ReceiveModal kind="shipment" source={receiving} onClose={() => setReceiving(null)} />}
	</div>
}
