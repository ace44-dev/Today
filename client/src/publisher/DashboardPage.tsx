import { ArrowDownRight, ArrowRight, ArrowUpRight, BookOpen, CircleDollarSign, Clock3, PackageCheck, Printer, ReceiptText, TrendingUp } from 'lucide-react'
import { Link } from 'react-router-dom'

import { usePublisherData } from './PublisherDataContext'
import { MOCK_NOW } from './mockOrders'
import { formatSum, orderCopies, orderTotal, STATUS_LABEL } from './orderStatus'
import type { OrderStatus } from './types'
import OrderStatusMark from './components/OrderStatusMark'

const STAGES: OrderStatus[] = ['new', 'preparing', 'ready', 'delivering', 'delivered']
const DAYS = ['Du', 'Se', 'Cho', 'Pay', 'Ju', 'Sha', 'Ya']

export default function PublisherDashboard() {
	const { orders, books, payments } = usePublisherData()
	const totalValue = orders.reduce((sum, order) => sum + orderTotal(order), 0)
	const copies = orders.reduce((sum, order) => sum + orderCopies(order), 0)
	const activeOrders = orders.filter(order => order.status !== 'delivered').length
	const newCount = orders.filter(order => order.status === 'new').length
	const inPrint = orders.filter(order => ['preparing', 'ready'].includes(order.status)).length
	const activeBooks = books.filter(book => book.active).length
	const paid = payments.reduce((sum, payment) => sum + payment.amount, 0)
	const debt = Math.max(totalValue - paid, 0)
	const stages = STAGES.map(status => ({ status, count: orders.filter(order => order.status === status).length }))
	const recent = [...orders].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 5)
	const topBooks = books.map(book => ({ book, quantity: orders.reduce((sum, order) => sum + order.lines.filter(line => line.bookId === book.id).reduce((subtotal, line) => subtotal + line.quantity, 0), 0) })).filter(item => item.quantity > 0).sort((a, b) => b.quantity - a.quantity).slice(0, 4)
	const week = Array.from({ length: 7 }, (_, index) => {
		const date = new Date(MOCK_NOW)
		date.setDate(date.getDate() - 6 + index)
		const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
		const dailyOrders = orders.filter(order => order.createdAt.slice(0, 10) === key)
		return { label: DAYS[(date.getDay() + 6) % 7], day: date.getDate(), total: dailyOrders.reduce((sum, order) => sum + orderTotal(order), 0), count: dailyOrders.length }
	})
	const maxTotal = Math.max(...week.map(day => day.total), 1)
	const weekCount = week.reduce((sum, day) => sum + day.count, 0)
	const weekTotal = week.reduce((sum, day) => sum + day.total, 0)
	const activeRatio = Math.round((activeOrders / Math.max(orders.length, 1)) * 100)
	const topBookTotal = Math.max(...topBooks.map(item => item.quantity), 1)

	return <div className="pub-view">
		<header className="pub-masthead is-compact">
			<div className="pub-masthead-actions">
				<span className="pub-demo"><i /> Namuna ma’lumotlar</span>
				<button type="button" className="pub-btn is-ghost" onClick={() => window.print()}><Printer size={15} /> Hisobotni chop etish</button>
			</div>
		</header>

		<section className="pub-kpis" aria-label="Nashriyot ko‘rsatkichlari">
			<article className="pub-kpi is-hero">
				<div className="pub-kpi-top"><span>JAMI BUYURTMA QIYMATI</span><span className="pub-kpi-icon"><CircleDollarSign size={16} /></span></div>
				<strong className="pub-kpi-value">{formatSum(totalValue)}<small>so‘m</small></strong>
				<footer className="pub-kpi-foot"><TrendingUp size={14} /> {orders.length} ta buyurtma bo‘yicha</footer>
			</article>
			<article className="pub-kpi">
				<div className="pub-kpi-top"><span>BAJARILMOQDA</span><span className="pub-kpi-icon"><Clock3 size={16} /></span></div>
				<strong className="pub-kpi-value">{activeOrders}<small>ta ish</small></strong>
				<footer className="pub-kpi-foot"><ArrowDownRight size={14} /> Yetkazib berish kutilmoqda</footer>
				<p className="pub-kpi-note">Yangi buyurtma <b>{newCount} ta</b></p>
			</article>
			<article className="pub-kpi">
				<div className="pub-kpi-top"><span>BOSMADAGI NUSXA</span><span className="pub-kpi-icon"><PackageCheck size={16} /></span></div>
				<strong className="pub-kpi-value">{copies}<small>dona</small></strong>
				<footer className="pub-kpi-foot"><BookOpen size={14} /> {inPrint} ta buyurtma ishlab chiqarishda</footer>
				<p className="pub-kpi-note">Eng ko‘p: <b>{topBooks[0]?.book.title ?? '—'}</b></p>
			</article>
			<article className="pub-kpi">
				<div className="pub-kpi-top"><span>FILIAL QOLDIG‘I</span><span className="pub-kpi-icon"><ReceiptText size={16} /></span></div>
				<strong className="pub-kpi-value">{formatSum(debt)}<small>so‘m</small></strong>
				<footer className="pub-kpi-foot"><ArrowUpRight size={14} /> {activeRatio}% hisob yopilgan</footer>
				<Link to="/accounts" className="pub-kpi-note">Hisobni ochish <ArrowRight size={11} /></Link>
			</article>
		</section>

		<section className="pub-dash-grid">
			<article className="pub-card">
				<header className="pub-card-head">
					<div><span className="pub-card-kicker">BUYURTMA OQIMI</span><h2 className="pub-card-title">Haftalik ko‘rinish</h2><p className="pub-card-sub">So‘nggi 7 kun ichida tushgan buyurtmalar qiymati</p></div>
					<span className="pub-chip">OXIRGI 7 KUN</span>
				</header>
				<div className="pub-flow-summary"><strong>{weekCount}<small> ta</small></strong><span>jami buyurtma <b>·</b> {formatSum(weekTotal)} so‘m</span></div>
				<div className="pub-chart" role="img" aria-label="So‘nggi yetti kun buyurtmalari">
					{week.map((day, index) => <div className={`pub-chart-col${day.total === 0 ? ' is-empty' : ''}${index === 6 ? ' is-current' : ''}`} key={`${day.day}-${index}`} title={`${day.label} ${day.day}: ${day.count} ta buyurtma · ${formatSum(day.total)} so‘m`}>
						<div className="pub-chart-track"><i className="pub-chart-bar" style={{ height: `${Math.max(day.total > 0 ? 6 : 2, (day.total / maxTotal) * 100)}%`, ['--bar-delay' as string]: `${index * 55}ms` } as React.CSSProperties} /></div>
						<span className="pub-chart-day">{day.label}</span>
						<span className="pub-chart-date">{day.day}</span>
					</div>)}
				</div>
				<footer className="pub-chart-foot"><span><i /> Buyurtma qiymati</span><Link to="/reports">Batafsil <ArrowRight size={13} /></Link></footer>
			</article>

			<article className="pub-card">
				<header className="pub-card-head">
					<div><span className="pub-card-kicker">ISHLAB CHIQARISH</span><h2 className="pub-card-title">Buyurtmalar holati</h2><p className="pub-card-sub">Har bir buyurtma qayerda turgani</p></div>
					<Link to="/orders" className="pub-card-link">Barchasi <ArrowRight size={13} /></Link>
				</header>
				<div className="pub-stage-total"><strong>{activeOrders}</strong><span>buyurtma<br />jarayonda</span></div>
				<div className="pub-stage-list">
					{stages.map(({ status, count }, index) => <div className={`pub-stage-row is-${status}`} key={status}>
						<span className="pub-stage-no">0{index + 1}</span>
						<span className="pub-stage-name">{STATUS_LABEL[status]}</span>
						<span className="pub-stage-bar"><i style={{ width: `${Math.max(4, (count / Math.max(orders.length, 1)) * 100)}%` }} /></span>
						<span className="pub-stage-count">{count}</span>
					</div>)}
				</div>
				<Link to="/orders" className="pub-card-action">Buyurtmalarni boshqarish <ArrowRight size={15} /></Link>
			</article>
		</section>

		<section className="pub-dash-grid pub-dash-lower">
			<article className="pub-card">
				<header className="pub-card-head">
					<div><span className="pub-card-kicker">OXIRGI TUSHGANLAR</span><h2 className="pub-card-title">Yangi buyurtmalar</h2><p className="pub-card-sub">Eng so‘nggi qabul qilingan buyurtmalar</p></div>
					<Link to="/orders" className="pub-card-link">Hammasini ochish <ArrowRight size={13} /></Link>
				</header>
				<div className="pub-table-wrap">
					<table className="pub-table">
						<thead><tr><th>MIJOZ</th><th>BUYURTMA</th><th>FILIAL</th><th>HOLATI</th><th>QIYMATI</th></tr></thead>
						<tbody>{recent.map(order => <tr key={order.number}>
							<td><span className="pub-customer"><i>{order.studentName.split(/\s+/).map(part => part[0]).slice(0, 2).join('').toUpperCase()}</i><b>{order.studentName}</b></span></td>
							<td><span className="pub-mono">{order.number}</span></td>
							<td>{order.branch}</td>
							<td><OrderStatusMark status={order.status} /></td>
							<td><span className="pub-amount">{formatSum(orderTotal(order))} <small>so‘m</small></span></td>
						</tr>)}</tbody>
					</table>
				</div>
			</article>

			<article className="pub-card">
				<header className="pub-card-head">
					<div><span className="pub-card-kicker">ENG KO‘P SO‘RALGAN</span><h2 className="pub-card-title">Talabdagi kitoblar</h2><p className="pub-card-sub">Katalogdagi faol nashrlar: {activeBooks} ta</p></div>
					<Link to="/books" className="pub-card-link">Katalog <ArrowRight size={13} /></Link>
				</header>
				<div className="pub-booklist">{topBooks.map(({ book, quantity }, index) => <div className="pub-bookrow" key={book.id}>
					<span className="pub-bookrow-rank">0{index + 1}</span>
					<i className="pub-cover" style={{ '--cover-color': book.coverColor } as React.CSSProperties}><b>{book.cover.split('\n').map(line => <i key={line}>{line}</i>)}</b><small>TODAY PRESS</small></i>
					<span className="pub-bookrow-copy"><b>{book.title}</b><small>{book.category}</small></span>
					<span className="pub-bookrow-count"><b>{quantity}<small> nusxa</small></b><span><i style={{ width: `${(quantity / topBookTotal) * 100}%` }} /></span></span>
				</div>)}</div>
				<Link to="/accounts" className="pub-debt"><span><ReceiptText size={14} /> Filiallar qarzi</span><strong>{formatSum(debt)} <small>so‘m</small></strong><ArrowRight size={15} /></Link>
			</article>
		</section>
	</div>
}
