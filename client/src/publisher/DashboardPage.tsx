import { ArrowRight, BookOpen, CircleDollarSign, Clock3, PackageCheck, Printer, ReceiptText } from 'lucide-react'
import { Link } from 'react-router-dom'

import { Status, Track } from '../bookflow/track'
import { Kpi, PageHead } from '../bookflow/ui'
import { usePublisherData } from './PublisherDataContext'
import { ORDER_STAGES, STATUS_LABEL, formatSum, orderCopies, orderTotal } from './orderStatus'
import { STAGE_DEFS, STATUS_ICON, STATUS_TONE, stageSteps } from './stages'

const DAYS = ['Du', 'Se', 'Cho', 'Pay', 'Ju', 'Sha', 'Ya']
const keyOf = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`

export default function PublisherDashboard() {
	const { orders, books, payments, now, demo } = usePublisherData()
	const totalValue = orders.reduce((sum, order) => sum + orderTotal(order), 0)
	const copies = orders.reduce((sum, order) => sum + orderCopies(order), 0)
	const active = orders.filter(order => order.status !== 'delivered').length
	const newCount = orders.filter(order => order.status === 'new').length
	const inPrint = orders.filter(order => order.status === 'preparing' || order.status === 'ready').length
	const paid = payments.reduce((sum, payment) => sum + payment.amount, 0)
	const debt = Math.max(totalValue - paid, 0)
	const stages = ORDER_STAGES.map(status => ({ status, count: orders.filter(order => order.status === status).length }))
	const recent = [...orders].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 6)
	const topBooks = books.map(book => ({ book, quantity: orders.reduce((sum, order) => sum + order.lines.filter(line => line.bookId === book.id).reduce((count, line) => count + line.quantity, 0), 0) })).filter(item => item.quantity > 0).sort((a, b) => b.quantity - a.quantity).slice(0, 5)
	const topMax = Math.max(...topBooks.map(item => item.quantity), 1)
	const week = Array.from({ length: 7 }, (_, index) => {
		const date = new Date(now)
		date.setDate(date.getDate() - 6 + index)
		const day = orders.filter(order => order.createdAt.slice(0, 10) === keyOf(date))
		return { label: DAYS[(date.getDay() + 6) % 7], date: date.getDate(), total: day.reduce((sum, order) => sum + orderTotal(order), 0), count: day.length, today: index === 6 }
	})
	const weekMax = Math.max(...week.map(day => day.total), 1)

	return <div className="bf-view">
		<PageHead title="Umumiy ko‘rinish" sub={demo ? 'Namuna ma’lumotlar' : 'Today Press: buyurtmalar, ishlab chiqarish va hisob-kitob'}>
			<button type="button" className="bf-btn is-ghost" onClick={() => window.print()}><Printer size={14} /> Chop etish</button>
		</PageHead>

		<section className="bf-kpis" aria-label="Nashriyot ko‘rsatkichlari">
			<Kpi hero label="BUYURTMALAR QIYMATI" value={formatSum(totalValue)} unit="so‘m" icon={<CircleDollarSign size={14} />} foot={<>{orders.length} ta buyurtma bo‘yicha</>} />
			<Kpi label="BAJARILMOQDA" value={active} unit="ta" icon={<Clock3 size={14} />} foot={<>{newCount} ta yangi buyurtma kutmoqda</>} />
			<Kpi label="BOSMADAGI NUSXA" value={copies} unit="dona" icon={<PackageCheck size={14} />} foot={<>{inPrint} ta buyurtma ishlab chiqarishda</>} />
			<Kpi danger={debt > 0} label="FILIAL QOLDIG‘I" value={formatSum(debt)} unit="so‘m" icon={<ReceiptText size={14} />} foot={<Link to="/accounts">Hisobni ochish <ArrowRight size={11} /></Link>} />
		</section>

		<div className="bf-two">
			<section className="bf-panel">
				<header className="bf-panel-head"><h2>Oxirgi buyurtmalar</h2><Link className="bf-link" to="/orders">Hammasi <ArrowRight size={11} /></Link></header>
				<div className="bf-table-wrap">
					<table className="bf-data-table is-flush">
						<thead><tr><th>Buyurtma</th><th>Jarayon</th><th>Holat</th><th className="is-num">Summa</th></tr></thead>
						<tbody>{recent.map(order => <tr key={order.number}>
							<td><Link className="bf-id" to="/orders">{order.number}</Link><small className="pp-sub">{order.studentName} · {order.branch}</small></td>
							<td><Track compact defs={STAGE_DEFS} steps={stageSteps(order.status)} /></td>
							<td><Status tone={STATUS_TONE[order.status]} icon={STATUS_ICON[order.status]}>{STATUS_LABEL[order.status]}</Status></td>
							<td className="is-num"><span className="bf-amount">{formatSum(orderTotal(order))}<small>so‘m</small></span></td>
						</tr>)}</tbody>
					</table>
					{orders.length === 0 && <div className="bf-empty">Hali buyurtma tushmagan.</div>}
				</div>
			</section>

			<section className="bf-panel">
				<header className="bf-panel-head"><h2>Ishlab chiqarish bosqichlari</h2><span className="bf-faint">{active} ta jarayonda</span></header>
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

		<div className="bf-two is-even">
			<section className="bf-panel">
				<header className="bf-panel-head"><h2>Haftalik oqim</h2><Link className="bf-link" to="/reports">Hisobotlar <ArrowRight size={11} /></Link></header>
				<div className="pp-chart-sum"><strong>{week.reduce((sum, day) => sum + day.count, 0)}</strong> ta buyurtma · {formatSum(week.reduce((sum, day) => sum + day.total, 0))} so‘m</div>
				<div className="pp-chart" role="img" aria-label="So‘nggi 7 kun buyurtmalari">{week.map((day, index) => <div key={index} className={`pp-chart-col${day.today ? ' is-today' : ''}${day.total > 0 ? ' has-value' : ''}`} title={`${day.label} ${day.date}: ${day.count} ta · ${formatSum(day.total)} so‘m`}>
					<div className="pp-chart-bar"><i style={{ height: `${day.total > 0 ? Math.max(8, (day.total / weekMax) * 100) : 2}%` }} /></div>
					<span>{day.label} {day.date}</span>
				</div>)}</div>
			</section>

			<section className="bf-panel">
				<header className="bf-panel-head"><h2>Talabdagi kitoblar</h2><Link className="bf-link" to="/books">Katalog <ArrowRight size={11} /></Link></header>
				<div className="pp-rows">{topBooks.map(({ book, quantity }, index) => <div className="pp-rank" key={book.id}>
					<em>{index + 1}</em>
					<span className="bf-book"><span className="bf-cover" style={{ background: book.coverColor }} aria-hidden="true">{book.cover.split('\n')[0].slice(0, 8)}</span><span><strong>{book.title}</strong><small>{book.category}</small></span></span>
					<span className="pp-bar"><i style={{ width: `${(quantity / topMax) * 100}%` }} /></span>
					<b>{quantity}<small> nusxa</small></b>
				</div>)}{topBooks.length === 0 && <div className="bf-empty">Hali buyurtma yo‘q.</div>}</div>
				<Link to="/accounts" className="pp-debt"><BookOpen size={14} /> Filiallar qarzi <strong>{formatSum(debt)} so‘m</strong><ArrowRight size={14} /></Link>
			</section>
		</div>
	</div>
}
