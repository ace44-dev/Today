import { ArrowDownRight, ArrowRight, ArrowUpRight, BookOpen, Boxes, CircleDollarSign, Clock3, PackageCheck, Printer, ReceiptText, Sparkles, TrendingUp } from 'lucide-react'
import { Link } from 'react-router-dom'

import { usePublisherData } from './PublisherDataContext'
import { MOCK_NOW } from './mockOrders'
import { formatSum, orderCopies, orderTotal, STATUS_LABEL } from './orderStatus'
import type { OrderStatus } from './types'

const STAGE_ORDER: OrderStatus[] = ['new', 'preparing', 'ready', 'delivering', 'delivered']
const DAY_LABELS = ['Du', 'Se', 'Cho', 'Pay', 'Ju', 'Sha', 'Ya']

function weekOrders(orders: ReturnType<typeof usePublisherData>['orders']) {
	const start = new Date(MOCK_NOW)
	start.setDate(start.getDate() - 6)
	return Array.from({ length: 7 }, (_, index) => {
		const day = new Date(start)
		day.setDate(start.getDate() + index)
		const key = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`
		const daily = orders.filter(order => order.createdAt.slice(0, 10) === key)
		return { label: DAY_LABELS[(day.getDay() + 6) % 7], date: day.getDate(), count: daily.length, amount: daily.reduce((sum, order) => sum + orderTotal(order), 0) }
	})
}

export default function PublisherDashboard() {
	const { orders, books, payments } = usePublisherData()
	const gross = orders.reduce((sum, order) => sum + orderTotal(order), 0)
	const uncompleted = orders.filter(order => order.status !== 'delivered').length
	const newCount = orders.filter(order => order.status === 'new').length
	const paid = payments.reduce((sum, payment) => sum + payment.amount, 0)
	const outstanding = Math.max(gross - paid, 0)
	const copies = orders.reduce((sum, order) => sum + orderCopies(order), 0)
	const stages = STAGE_ORDER.map(status => ({ status, count: orders.filter(order => order.status === status).length }))
	const topBooks = books.map(book => ({ book, copies: orders.reduce((sum, order) => sum + order.lines.filter(line => line.bookId === book.id).reduce((count, line) => count + line.quantity, 0), 0) })).filter(item => item.copies > 0).sort((a, b) => b.copies - a.copies).slice(0, 4)
	const week = weekOrders(orders)
	const maxValue = Math.max(...week.map(item => item.amount), 1)
	const recentOrders = [...orders].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 5)
	const branchDebts = [...new Set(orders.map(order => order.branch))].map(branch => {
		const amount = orders.filter(order => order.branch === branch).reduce((sum, order) => sum + orderTotal(order), 0)
		const branchPaid = payments.filter(payment => payment.branch === branch).reduce((sum, payment) => sum + payment.amount, 0)
		return { branch, due: Math.max(amount - branchPaid, 0) }
	}).sort((a, b) => b.due - a.due).slice(0, 3)

	return <div className="pub-dashboard">
		<header className="pub-page-heading">
			<div><div className="pub-eyebrow"><span /> BOSMAXONA ISH JARAYONI <i>·</i> <time>{MOCK_NOW.toLocaleDateString('uz-UZ', { weekday: 'long', day: 'numeric', month: 'long' })}</time></div><h1>Nashriyot <em>markazi.</em></h1><p>Buyurtma, ishlab chiqarish va hisob-kitoblar bir oynada.</p></div>
			<div className="pub-page-actions"><span className="pub-demo-tag"><i /> Namuna ma’lumotlar</span><button className="pub-primary-button" type="button" onClick={() => window.print()}><Printer size={15} /> Hisobotni chop etish</button></div>
		</header>

		<section className="pub-hero-card">
			<div className="pub-hero-copy"><span className="pub-hero-overline"><Sparkles size={13} /> BUGUNGI ISHLAB CHIQARISH</span><h2>Har bir sahifa,<br /><i>o‘z vaqtida.</i></h2><p>Yangi buyurtmalarni ko‘rib chiqing, joriy bosqichlarni nazorat qiling va filiallar bilan hisobni aniqlang.</p><Link to="/orders" className="pub-hero-link">Buyurtmalarni ko‘rish <ArrowRight size={16} /></Link></div>
			<div className="pub-hero-art" aria-hidden="true"><div className="pub-paper-sheet"><span>TODAY PRESS</span><strong>Matbaa<br />san’ati.</strong><i>O‘QISHGA YANGI NIGOH</i><b>01 / 26</b></div><div className="pub-paper-shadow" /><div className="pub-hero-stamp">NASHR<br />SIFATI<br /><span>✳</span></div></div>
			<div className="pub-hero-foot"><span><i /> BOSMAXONA HOLATI</span><strong><span /> Ish jarayoni faol</strong><span className="pub-hero-foot-right">OXIRGI YANGILANISH <b>hozirgina</b></span></div>
		</section>

		<section className="pub-kpi-grid" aria-label="Asosiy ko‘rsatkichlar">
			<article className="pub-kpi-card pub-kpi-primary"><div className="pub-kpi-top"><span>JAMI BUYURTMA QIYMATI</span><span className="pub-kpi-icon"><CircleDollarSign size={18} /></span></div><strong>{formatSum(gross)} <i>so‘m</i></strong><small><TrendingUp size={13} /> {orders.length} ta buyurtma bo‘yicha</small><div className="pub-kpi-footline"><span style={{ width: `${Math.min(100, Math.round((paid / Math.max(gross, 1)) * 100))}%` }} /></div><p>{Math.round((paid / Math.max(gross, 1)) * 100)}% hisob yopilgan <b>{formatSum(outstanding)} so‘m qarz</b></p></article>
			<article className="pub-kpi-card"><div className="pub-kpi-top"><span>BAJARILMAGAN</span><span className="pub-kpi-icon rust"><Clock3 size={18} /></span></div><strong>{uncompleted}<i> ta</i></strong><small><ArrowDownRight size={13} /> Yetkazishni kutmoqda</small><div className="pub-kpi-mini-stages">{STAGE_ORDER.slice(0, 4).map((status, index) => <i key={status} className={`stage-mark stage-${status}`} style={{ opacity: Math.max(.27, 1 - index * .16) }} />)}</div><p>Yangi buyurtma <b>{newCount} ta</b></p></article>
			<article className="pub-kpi-card"><div className="pub-kpi-top"><span>BOSMADAGI NUSXALAR</span><span className="pub-kpi-icon blue"><Boxes size={18} /></span></div><strong>{copies}<i> dona</i></strong><small><PackageCheck size={13} /> {orders.filter(order => ['preparing', 'ready'].includes(order.status)).length} buyurtma ishlab chiqarishda</small><div className="pub-kpi-bookmarks"><span /><span /><span /><span /><span /><span /><span /></div><p>Eng ko‘p: <b>{topBooks[0]?.book.title ?? '—'}</b></p></article>
			<article className="pub-kpi-card"><div className="pub-kpi-top"><span>FILIAL QARZI</span><span className="pub-kpi-icon gold"><ReceiptText size={18} /></span></div><strong>{formatSum(outstanding)}<i> so‘m</i></strong><small><ArrowUpRight size={13} /> Qo‘lda hisob-kitob</small><div className="pub-debt-mini">{branchDebts.slice(0, 3).map(item => <span key={item.branch}><i />{item.branch}<b>{formatSum(item.due)}</b></span>)}</div><p>To‘lov yozuvlari bilan yangilanadi <Link to="/accounts">Hisobni ochish →</Link></p></article>
		</section>

		<div className="pub-dashboard-grid">
			<section className="pub-panel pub-flow-panel"><div className="pub-panel-heading"><div><span className="pub-panel-kicker">BUYURTMA OQIMI</span><h2>Haftalik ko‘rinish</h2><p>So‘nggi 7 kun ichida tushgan buyurtmalar</p></div><span className="pub-period-chip">25 noy — 1 dek</span></div><div className="pub-chart-summary"><strong>{week.reduce((sum, day) => sum + day.count, 0)} <i>ta</i></strong><span>jami buyurtma <b>·</b> <em>{formatSum(week.reduce((sum, day) => sum + day.amount, 0))} so‘m</em></span></div><div className="pub-bar-chart" role="img" aria-label="Hafta kunlari bo‘yicha buyurtma summalari">{week.map((item, index) => <div className={`pub-bar-column${item.count ? ' has-value' : ''}${index === 6 ? ' current' : ''}`} key={`${item.label}-${item.date}`}><span className="pub-bar-value">{item.count ? item.count : ''}</span><div className="pub-bar-track"><i style={{ height: `${item.amount ? Math.max(12, (item.amount / maxValue) * 100) : 4}%` }} /></div><small>{item.label}</small><b>{item.date}</b></div>)}</div><div className="pub-chart-legend"><span><i /> Buyurtma qiymati</span><span>So‘nggi hafta</span></div></section>

			<section className="pub-panel pub-pipeline-panel"><div className="pub-panel-heading"><div><span className="pub-panel-kicker">ISH BOSQICHLARI</span><h2>Buyurtmalar holati</h2><p>Har bir buyurtma qayerda turgani</p></div><Link to="/orders" className="pub-panel-link">Barchasi <ArrowRight size={14} /></Link></div><div className="pub-pipeline-total"><strong>{orders.length}</strong><span>buyurtma<br />jarayonda</span></div><div className="pub-pipeline-list">{stages.map(({ status, count }, index) => <div className="pub-pipeline-row" key={status}><span className={`pub-pipeline-index step-${status}`}>0{index + 1}</span><span className="pub-pipeline-name">{STATUS_LABEL[status]}</span><span className="pub-pipeline-bar"><i style={{ width: `${orders.length ? Math.max(count ? 12 : 0, (count / orders.length) * 100) : 0}%` }} /></span><strong>{count}</strong></div>)}</div><div className="pub-pipeline-note"><span><Sparkles size={14} /></span><p>Yangi buyurtma kelganda <b>“Buyurtmalar”</b> bo‘limida darhol ko‘rinadi.</p></div></section>

			<section className="pub-panel pub-recent-panel"><div className="pub-panel-heading"><div><span className="pub-panel-kicker">OXIRGI TUSHGANLAR</span><h2>Yangi buyurtmalar</h2><p>O‘quvchi va kitoblar bo‘yicha qisqa ko‘rinish</p></div><Link to="/orders" className="pub-panel-link">Hammasi <ArrowRight size={14} /></Link></div><div className="pub-recent-table"><div className="pub-recent-head"><span>O‘QUVCHI</span><span>BUYURTMA</span><span>SUMMA</span><span>HOLAT</span></div>{recentOrders.map(order => <Link to="/orders" className="pub-recent-row" key={order.number}><span className="pub-order-person"><i>{order.studentName.trim().split(/\s+/).map(part => part[0]).slice(0, 2).join('').toUpperCase()}</i><b>{order.studentName}<small>{order.branch} filiali</small></b></span><span className="pub-order-number">{order.number}<small>{orderCopies(order)} nusxa</small></span><strong className="pub-order-sum">{formatSum(orderTotal(order))} <i>so‘m</i></strong><span className={`pub-status-pill status-${order.status}`}><i />{STATUS_LABEL[order.status]}</span></Link>)}</div></section>

			<section className="pub-panel pub-topbooks-panel"><div className="pub-panel-heading"><div><span className="pub-panel-kicker">TALABDAGI NASHRLAR</span><h2>Ko‘p buyurtma qilingan</h2><p>Kitoblar bo‘yicha olingan nusxalar</p></div><Link to="/books" className="pub-panel-link">Katalog <ArrowRight size={14} /></Link></div><div className="pub-topbooks-list">{topBooks.map(({ book, copies: ordered }, index) => <div className="pub-topbook-row" key={book.id}><span className={`pub-cover-tile cover-${book.id}`} style={{ '--cover-color': book.coverColor } as React.CSSProperties}><b>{book.cover.split('\n').map(line => <i key={line}>{line}</i>)}</b><small>TODAY PRESS</small></span><span className="pub-topbook-copy"><strong>{book.title}</strong><small>{book.category} · {formatSum(book.price)} so‘m</small><span><i style={{ width: `${Math.max(12, (ordered / topBooks[0].copies) * 100)}%` }} /></span></span><b className="pub-topbook-rank">0{index + 1}<small>{ordered} nusxa</small></b></div>)}</div><div className="pub-books-footer"><BookOpen size={14} /><span>Katalogdagi faol nashrlar</span><strong>{books.filter(book => book.active).length}</strong></div></section>
		</div>
	</div>
}
