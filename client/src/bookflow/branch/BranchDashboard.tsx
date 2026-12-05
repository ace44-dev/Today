import { AlertTriangle, ArrowRight, BookOpen, CircleDollarSign, ClipboardList, PackageCheck, Timer } from 'lucide-react'
import { Link } from 'react-router-dom'

import { useBookflow } from '../useBookflow'
import { branchDebt, dueLabel, overdueShipments, paymentState, REQUEST_STATE_LABEL, requestState, shipmentTotal, totalStock, formatSum } from '../selectors'
import { Kpi, PageHead, Pill } from '../ui'
import { fmtDate, REQUEST_TONE, summarize } from '../format'

export default function BranchDashboard() {
	const { state, branchId, now, actions, report } = useBookflow()
	const branch = state.branches.find(item => item.id === branchId)
	const shipments = state.shipments.filter(item => item.branchId === branchId)
	const requests = state.requests.filter(item => item.branchId === branchId)
	const debt = branchDebt(shipments, branchId)
	const overdue = overdueShipments(shipments, now)
	const overdueSum = overdue.reduce((sum, item) => sum + shipmentTotal(item), 0)
	const toReceive = shipments.filter(item => !item.receivedAt)
	const dueSoon = shipments.filter(item => paymentState(item, now) === 'due_soon')
	const active = requests.filter(item => !['closed', 'cancelled'].includes(requestState(item, state)))
	const base = (path: string) => (window.location.hostname.toLowerCase().startsWith('branch.') ? path : `/branch${path}`)

	return <div className="pub-view">
		<PageHead title={`${branch?.name ?? 'Filial'} filiali`} sub="Kitob so‘rovlari, filialdagi qoldiq va ombor mudiriga to‘lanadigan qarz bir joyda.">
			<Link className="pub-btn" to={base('/requests')}><ClipboardList size={15} /> Kitob so‘rash</Link>
		</PageHead>

		<section className="bf-kpis" aria-label="Filial ko‘rsatkichlari">
			<Kpi hero label="JORIY QARZ" value={formatSum(debt)} unit="so‘m" icon={<CircleDollarSign size={16} />} foot={<>{shipments.filter(item => !item.paidAt).length} ta yuborma to‘lanmagan</>} />
			<Kpi danger={overdue.length > 0} label="MUDDATI O‘TGAN" value={overdue.length} unit="ta" icon={<AlertTriangle size={16} />} foot={overdue.length ? <>{formatSum(overdueSum)} so‘m kechikkan</> : <>Kechikish yo‘q</>} />
			<Kpi label="FAOL SO‘ROVLAR" value={active.length} unit="ta" icon={<ClipboardList size={16} />} foot={<>{toReceive.length} ta yuborma qabulni kutmoqda</>} />
			<Kpi label="FILIALDAGI KITOB" value={totalStock(state, branchId)} unit="dona" icon={<BookOpen size={16} />} foot={<Link to={base('/stock')}>Mavjud kitoblar <ArrowRight size={12} /></Link>} />
		</section>

		{(overdue.length > 0 || toReceive.length > 0 || dueSoon.length > 0) && <section className="bf-attentions" aria-label="Diqqat talab qiladi">
			{overdue.map(item => <div key={item.id} className="bf-attention is-danger">
				<i><AlertTriangle size={17} /></i>
				<p><strong>{item.number}</strong> uchun to‘lov muddati o‘tgan<small>{formatSum(shipmentTotal(item))} so‘m · {dueLabel(item, now)} · muddat {fmtDate(item.dueDate)}</small></p>
				<Link className="pub-btn is-ghost is-quiet" to={base('/payments')}>To‘lovlar</Link>
			</div>)}
			{toReceive.map(item => <div key={item.id} className="bf-attention is-warn">
				<i><PackageCheck size={17} /></i>
				<p><strong>{item.number}</strong> yuborildi — kitoblarni sanab qabul qiling<small>{summarize(state, item.lines)} · {fmtDate(item.shippedAt)}</small></p>
				<button type="button" className="pub-btn is-quiet" onClick={() => report(actions.receiveShipment(item.id), `${item.number} qabul qilindi.`)}>Qabul qildim</button>
			</div>)}
			{dueSoon.map(item => <div key={item.id} className="bf-attention is-warn">
				<i><Timer size={17} /></i>
				<p><strong>{item.number}</strong> to‘lov muddati yaqin<small>{formatSum(shipmentTotal(item))} so‘m · {dueLabel(item, now)} · muddat {fmtDate(item.dueDate)}</small></p>
				<Link className="pub-btn is-ghost is-quiet" to={base('/payments')}>To‘lovlar</Link>
			</div>)}
		</section>}

		<section className="pub-card">
			<header className="pub-card-head">
				<div><span className="pub-card-kicker">OXIRGI SO‘ROVLAR</span><h2 className="pub-card-title">So‘rovlar holati</h2><p className="pub-card-sub">Ombor mudiri qabul qilgan va yuborgan kitoblar.</p></div>
				<Link className="pub-card-link" to={base('/requests')}>Hammasi <ArrowRight size={13} /></Link>
			</header>
			<div className="bf-list">
				{requests.slice(0, 5).map(item => {
					const status = requestState(item, state)
					return <div className="bf-item" key={item.id}>
						<div className="bf-item-main"><strong>{item.number}</strong><small>{summarize(state, item.lines)} · {fmtDate(item.createdAt)}</small></div>
						<div className="bf-item-side"><Pill tone={REQUEST_TONE[status]}>{REQUEST_STATE_LABEL[status]}</Pill></div>
					</div>
				})}
				{requests.length === 0 && <div className="pub-empty">Hali so‘rov yuborilmagan.</div>}
			</div>
		</section>
	</div>
}
