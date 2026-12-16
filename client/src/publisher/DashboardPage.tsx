import { ArrowRight, ChartNoAxesCombined, CircleDollarSign, Clock3, PackageCheck, Printer, ReceiptText } from 'lucide-react'
import { Link } from 'react-router-dom'

import { formatSum } from '../bookflow/selectors'
import { Status } from '../bookflow/track'
import { Kpi, PageHead } from '../bookflow/ui'
import { useSupplier } from '../bookflow/useSupplier'
import { ORDER_STAGES, STATUS_LABEL } from './orderStatus'
import { STATUS_ICON, STATUS_TONE } from './stages'
import { printCopies, printTotal, usePrintOrders } from './usePrintOrders'

/** Nashriyot bosh sahifasi: ombor buyurtmalari, bosqichlar va ombor oldidagi qarz. */
export default function PublisherDashboard() {
	const { orders, loaded } = usePrintOrders()
	const { data: ledger } = useSupplier()
	const active = orders.filter(order => order.status !== 'delivered')
	const newCount = orders.filter(order => order.status === 'new').length
	const inPrint = orders.filter(order => order.status === 'preparing' || order.status === 'ready').length
	const copies = active.reduce((sum, order) => sum + printCopies(order), 0)
	const stages = ORDER_STAGES.map(status => ({ status, count: orders.filter(order => order.status === status).length }))
	const recent = [...orders].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 6)
	const debt = ledger?.debt ?? 0

	return <div className="bf-view">
		<PageHead icon={ChartNoAxesCombined} title="Umumiy köriniş">
			<button type="button" className="bf-btn is-ghost" onClick={() => window.print()}><Printer size={14} /> Çop etiş</button>
		</PageHead>

		<section className="bf-kpis" aria-label="Naşriyot körsatkiçlari">
			<Kpi hero label="OMBOR QARZI" value={formatSum(debt)} unit="söm" icon={<CircleDollarSign size={14} />} foot={<Link to="/accounts">Hisob-kitobni oçiş <ArrowRight size={11} /></Link>} />
			<Kpi label="BAJARILMOQDA" value={active.length} unit="ta" icon={<Clock3 size={14} />} foot={<>{newCount} ta yangi buyurtma kutmoqda</>} />
			<Kpi label="BOSMADAGI NUSXA" value={copies} unit="dona" icon={<PackageCheck size={14} />} foot={<>{inPrint} ta buyurtma işlab çiqarişda</>} />
			<Kpi label="TÖLANGAN" value={formatSum(ledger?.paid ?? 0)} unit="söm" icon={<ReceiptText size={14} />} foot={<>Jami hisoblangan {formatSum(ledger?.owed ?? 0)} söm</>} />
		</section>

		<div className="bf-two">
			<section className="bf-panel">
				<header className="bf-panel-head"><h2>Oxirgi buyurtmalar</h2><Link className="bf-link" to="/print-orders">Hammasi <ArrowRight size={11} /></Link></header>
				<div className="bf-table-wrap">
					<table className="bf-data-table is-flush">
						<thead><tr><th>Buyurtma</th><th>Holat</th><th className="is-num">Summa</th></tr></thead>
						<tbody>{recent.map(order => <tr key={order.id}>
							<td><Link className="bf-id" to="/print-orders">{order.number}</Link><small className="pp-sub">{printCopies(order)} nusxa</small></td>
							<td><Status tone={STATUS_TONE[order.status]} icon={STATUS_ICON[order.status]}>{STATUS_LABEL[order.status]}</Status></td>
							<td className="is-num"><span className="bf-amount">{formatSum(printTotal(order))}<small>söm</small></span></td>
						</tr>)}</tbody>
					</table>
					{orders.length === 0 && <div className="bf-empty">{loaded ? 'Hali ombor buyurtmasi yöq.' : 'Yuklanmoqda…'}</div>}
				</div>
			</section>

			<section className="bf-panel">
				<header className="bf-panel-head"><h2>Işlab çiqariş bosqiçlari</h2><span className="bf-faint">{active.length} ta jarayonda</span></header>
				<div className="pp-rows">{stages.map(({ status, count }) => {
					const Icon = STATUS_ICON[status]
					return <div className="pp-row-line" key={status}>
						<i className={`bf-sicon is-${STATUS_TONE[status]}`}><Icon size={11} strokeWidth={3} /></i>
						<span>{STATUS_LABEL[status]}</span>
						<span className="pp-bar"><i style={{ width: `${(count / Math.max(orders.length, 1)) * 100}%` }} /></span>
						<b>{count}</b>
					</div>
				})}</div>
			</section>
		</div>
	</div>
}
