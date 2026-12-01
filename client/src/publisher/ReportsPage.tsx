import { useMemo, useState } from 'react'
import { ArrowDownToLine, CalendarRange, FileSpreadsheet, Printer, TrendingUp } from 'lucide-react'

import { usePublisherData } from './PublisherDataContext'
import { formatSum, orderCopies, orderTotal, STATUS_LABEL } from './orderStatus'
import type { OrderStatus } from './types'

const STATUS_ORDER: OrderStatus[] = ['new', 'preparing', 'ready', 'delivering', 'delivered']
const MONTHS = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr']

function monthLabel(value: string) {
	const [year, month] = value.split('-')
	return `${MONTHS[Number(month) - 1]} ${year}`
}

export default function ReportsPage() {
	const { orders, payments, books, demo } = usePublisherData()
	const months = [...new Set(orders.map(order => order.createdAt.slice(0, 7)))].sort().reverse()
	const [month, setMonth] = useState(months[0] ?? new Date().toISOString().slice(0, 7))
	const filteredOrders = useMemo(() => orders.filter(order => order.createdAt.startsWith(month)), [orders, month])
	const total = filteredOrders.reduce((sum, order) => sum + orderTotal(order), 0)
	const totalCopies = filteredOrders.reduce((sum, order) => sum + orderCopies(order), 0)
	const paid = payments.filter(payment => payment.date.startsWith(month)).reduce((sum, payment) => sum + payment.amount, 0)
	const statusRows = STATUS_ORDER.map(status => ({ status, count: filteredOrders.filter(order => order.status === status).length }))
	const topBooks = books.map(book => ({ book, quantity: filteredOrders.reduce((sum, order) => sum + order.lines.filter(line => line.bookId === book.id).reduce((count, line) => count + line.quantity, 0), 0) })).filter(item => item.quantity > 0).sort((a, b) => b.quantity - a.quantity)
	const byBranch = [...new Set(filteredOrders.map(order => order.branch))].map(branch => ({ branch, count: filteredOrders.filter(order => order.branch === branch).length, total: filteredOrders.filter(order => order.branch === branch).reduce((sum, order) => sum + orderTotal(order), 0) })).sort((a, b) => b.total - a.total)

	function downloadCsv() {
		const rows = [
			['Buyurtma raqami', 'O‘quvchi', 'Filial', 'Sana', 'Holat', 'Nusxa', 'Summa'],
			...filteredOrders.map(order => [order.number, order.studentName, order.branch, order.createdAt, STATUS_LABEL[order.status], String(orderCopies(order)), String(orderTotal(order))]),
		]
		const csv = `\uFEFF${rows.map(row => row.map(value => `"${String(value).replaceAll('"', '""')}"`).join(';')).join('\r\n')}`
		const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
		const anchor = document.createElement('a')
		anchor.href = url
		anchor.download = `today-press-${month}.csv`
		anchor.click()
		URL.revokeObjectURL(url)
	}

	return <div className="pub-view">
		<header className="pub-masthead is-compact">
			<div className="pub-masthead-actions">
				<label className="pub-month">
					<CalendarRange size={15} />
					<select value={month} onChange={event => setMonth(event.target.value)}>{months.length ? months.map(value => <option value={value} key={value}>{monthLabel(value)}</option>) : <option value={month}>{monthLabel(month)}</option>}</select>
				</label>
				<button type="button" className="pub-btn is-ghost" onClick={() => window.print()}><Printer size={15} /> PDF / Chop etish</button>
				<button type="button" className="pub-btn" onClick={downloadCsv}><ArrowDownToLine size={15} /> Excel uchun CSV</button>
			</div>
		</header>

		<div className="pub-report-note">
			<FileSpreadsheet size={16} />
			<span>CSV Excel’da ochiladi. PDF uchun “Chop etish” tugmasidan <b>Save as PDF</b> ni tanlang.</span>
			{demo && <span className="pub-demo"><i /> Namuna ma’lumotlar</span>}
		</div>

		<section className="pub-stat-strip" aria-label="Davr ko‘rsatkichlari">
			<article className="pub-stat"><small>BUYURTMA QIYMATI</small><strong>{formatSum(total)} <i>so‘m</i></strong><span>{filteredOrders.length} ta buyurtma</span></article>
			<article className="pub-stat"><small>JAMI NUSXA</small><strong>{totalCopies} <i>dona</i></strong><span>Kitoblar bo‘yicha umumiy</span></article>
			<article className="pub-stat"><small>QABUL QILINGAN TO‘LOV</small><strong>{formatSum(paid)} <i>so‘m</i></strong><span>Shu davrda qo‘lda kiritilgan</span></article>
			<article className="pub-stat is-ink"><small>DAVR</small><strong>{monthLabel(month)}</strong><span><TrendingUp size={12} /> Nashriyot faoliyati</span></article>
		</section>

		<div className="pub-report-grid">
			<section className="pub-card">
				<header className="pub-card-head"><div><span className="pub-card-kicker">BUYURTMA HOLATI</span><h2 className="pub-card-title">Bajarilish bosqichlari</h2><p className="pub-card-sub">Tanlangan davrda tushgan buyurtmalar</p></div></header>
				<div className="pub-stage-report">{statusRows.map(({ status, count }) => <div className="pub-stage-report-row" key={status}>
					<span className={`pub-stage-dot is-${status}`} />
					<span>{STATUS_LABEL[status]}</span>
					<b>{count}<small> ta</small></b>
					<span className="pub-progress-line"><i className={`is-${status}`} style={{ width: `${filteredOrders.length ? (count / filteredOrders.length) * 100 : 0}%` }} /></span>
				</div>)}</div>
			</section>

			<section className="pub-card">
				<header className="pub-card-head"><div><span className="pub-card-kicker">TOP NASHRLAR</span><h2 className="pub-card-title">Talab reytingi</h2><p className="pub-card-sub">Buyurtma nusxalari bo‘yicha</p></div></header>
				<div className="pub-rank-list">{topBooks.slice(0, 5).map((item, index) => <article className="pub-rank" key={item.book.id}>
					<span>{String(index + 1).padStart(2, '0')}</span>
					<span className="pub-rank-copy"><strong>{item.book.title}</strong><small>{item.book.category}</small></span>
					<b>{item.quantity}<small> nusxa</small></b>
				</article>)}{!topBooks.length && <div className="pub-empty">Bu davrda kitob buyurtmasi yo‘q.</div>}</div>
			</section>

			<section className="pub-card pub-branch-report">
				<header className="pub-card-head"><div><span className="pub-card-kicker">FILIAL TAQSIMOTI</span><h2 className="pub-card-title">Buyurtmalar manbasi</h2><p className="pub-card-sub">Buyurtma qiymati filiallar kesimida</p></div></header>
				<div className="pub-branch-list">{byBranch.map(item => <article className="pub-branch-row" key={item.branch}>
					<i>{item.branch.slice(0, 1)}</i>
					<span><strong>{item.branch}</strong><small>{item.count} ta buyurtma</small></span>
					<b>{formatSum(item.total)} <small>so‘m</small></b>
				</article>)}{!byBranch.length && <div className="pub-empty">Bu davrda buyurtma yo‘q.</div>}</div>
			</section>
		</div>
	</div>
}
