import { AlertTriangle, ArrowRight, Boxes, ClipboardList, Landmark, PackageCheck, Printer } from 'lucide-react'
import { Link } from 'react-router-dom'

import { useBookflow } from '../useBookflow'
import { branchDebt, branchName, dueLabel, formatSum, openPrintOrders, outstandingLines, overdueShipments, REQUEST_STATE_LABEL, requestState, shipmentTotal, stockOf, totalStock } from '../selectors'
import { WAREHOUSE } from '../types'
import { Kpi, PageHead, Pill } from '../ui'
import { fmtDate, REQUEST_TONE, summarize } from '../format'

export default function WarehouseDashboard() {
	const { state, now, actions, report } = useBookflow()
	const base = (path: string) => (window.location.hostname.toLowerCase().startsWith('warehouse.') ? path : `/warehouse${path}`)
	const needsAction = state.requests.filter(item => ['new', 'partial'].includes(requestState(item, state)))
	const toReceive = state.printOrders.filter(order => order.status === 'delivered' && !order.receivedAt)
	const overdue = overdueShipments(state.shipments, now)
	const debt = branchDebt(state.shipments, null)
	const shortRequests = needsAction.filter(item => outstandingLines(item, state.shipments).some(line => stockOf(state, WAREHOUSE, line.bookId) < line.quantity))

	const perBranch = state.branches.map(branch => ({
		branch,
		debt: branchDebt(state.shipments, branch.id),
		overdue: overdueShipments(state.shipments, now, branch.id),
		stock: totalStock(state, branch.id),
	}))

	return <div className="pub-view">
		<PageHead title="Markaziy ombor" sub="Filiallar so‘rovi, tipografiya buyurtmalari va filiallardan tushadigan to‘lovlar — hammasi bitta joyda.">
			<Link className="pub-btn" to={base('/requests')}><ClipboardList size={15} /> So‘rovlarni ko‘rish</Link>
		</PageHead>

		<section className="bf-kpis" aria-label="Ombor ko‘rsatkichlari">
			<Kpi hero label="FILIALLARDAN QARZ" value={formatSum(debt)} unit="so‘m" icon={<Landmark size={16} />} foot={<>{overdue.length} ta yuborma muddatidan o‘tgan</>} />
			<Kpi label="KUTAYOTGAN SO‘ROV" value={needsAction.length} unit="ta" icon={<ClipboardList size={16} />} foot={<>{shortRequests.length} tasida kitob yetmaydi</>} />
			<Kpi label="TIPOGRAFIYADA" value={openPrintOrders(state.printOrders).length} unit="ta" icon={<Printer size={16} />} foot={<>{toReceive.length} ta qabulga tayyor</>} />
			<Kpi label="OMBORDAGI KITOB" value={totalStock(state, WAREHOUSE)} unit="dona" icon={<Boxes size={16} />} foot={<Link to={base('/stock')}>Ombor va filiallar <ArrowRight size={12} /></Link>} />
		</section>

		{(overdue.length > 0 || toReceive.length > 0) && <section className="bf-attentions" aria-label="Diqqat talab qiladi">
			{toReceive.map(order => <div key={order.id} className="bf-attention is-warn">
				<i><PackageCheck size={17} /></i>
				<p><strong>{order.number}</strong> tipografiyadan yetkazildi — omborga qabul qiling<small>{summarize(state, order.lines)}</small></p>
				<button type="button" className="pub-btn is-quiet" onClick={() => report(actions.receivePrintOrder(order.id), `${order.number} omborga qabul qilindi.`)}>Qabul qildim</button>
			</div>)}
			{overdue.map(item => <div key={item.id} className="bf-attention is-danger">
				<i><AlertTriangle size={17} /></i>
				<p><strong>{branchName(state, item.branchId)}</strong> · {item.number} to‘lovi kechikkan<small>{formatSum(shipmentTotal(item))} so‘m · {dueLabel(item, now)} · muddat {fmtDate(item.dueDate)}</small></p>
				<Link className="pub-btn is-ghost is-quiet" to={base('/payments')}>To‘lovlar</Link>
			</div>)}
		</section>}

		<div className="bf-two">
			<section className="pub-card">
				<header className="pub-card-head">
					<div><span className="pub-card-kicker">QABUL QILINADIGANLAR</span><h2 className="pub-card-title">Filial so‘rovlari</h2><p className="pub-card-sub">Omborda bo‘lsa darhol yuboring, bo‘lmasa tipografiyaga buyurtma bering.</p></div>
					<Link className="pub-card-link" to={base('/requests')}>Hammasi <ArrowRight size={13} /></Link>
				</header>
				<div className="bf-list">
					{state.requests.filter(item => requestState(item, state) !== 'cancelled').slice(0, 5).map(item => {
						const status = requestState(item, state)
						return <div className="bf-item" key={item.id}>
							<div className="bf-item-main"><strong>{branchName(state, item.branchId)} · {item.number}</strong><small>{summarize(state, item.lines)} · {fmtDate(item.createdAt)}</small></div>
							<div className="bf-item-side"><Pill tone={REQUEST_TONE[status]}>{REQUEST_STATE_LABEL[status]}</Pill></div>
						</div>
					})}
					{state.requests.length === 0 && <div className="pub-empty">So‘rovlar hali yo‘q.</div>}
				</div>
			</section>

			<section className="pub-card">
				<header className="pub-card-head">
					<div><span className="pub-card-kicker">FILIALLAR KESIMIDA</span><h2 className="pub-card-title">Qarz va qoldiq</h2></div>
					<Link className="pub-card-link" to={base('/payments')}>To‘lovlar <ArrowRight size={13} /></Link>
				</header>
				<div className="bf-list">
					{perBranch.map(item => <div className="bf-item" key={item.branch.id}>
						<div className="bf-item-main"><strong>{item.branch.name}</strong><small>Filialda {item.stock} dona kitob{item.overdue.length ? ` · ${item.overdue.length} ta kechikkan` : ''}</small></div>
						<div className="bf-item-side"><span className="bf-amount" style={item.overdue.length ? { color: 'var(--bf-danger)' } : undefined}>{formatSum(item.debt)}<small>so‘m</small></span></div>
					</div>)}
				</div>
			</section>
		</div>
	</div>
}
