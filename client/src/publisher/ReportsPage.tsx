import { useMemo, useState } from 'react'
import { ArrowDownToLine, CalendarRange, FileSpreadsheet, Printer, TrendingUp } from 'lucide-react'

import { usePublisherData } from './PublisherDataContext'
import { formatSum, orderCopies, orderTotal, STATUS_LABEL } from './orderStatus'
import type { OrderStatus } from './types'

const STATUS_ORDER: OrderStatus[] = ['new', 'preparing', 'ready', 'delivering', 'delivered']

function monthLabel(value: string) {
	return new Date(`${value}-01T12:00:00`).toLocaleDateString('uz-UZ', { month: 'long', year: 'numeric' })
}

export default function ReportsPage() {
	const { orders, payments, books } = usePublisherData()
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

	return <div className="pub-reports-page">
		<header className="pub-page-heading"><div><div className="pub-eyebrow"><span /> TAHLIL VA EKSPORT</div><h1>Davr <em>hisoboti.</em></h1><p>Buyurtma, nusxa va to‘lovlarni tanlangan davr bo‘yicha ko‘ring.</p></div><div className="pub-page-actions"><label className="pub-month-picker"><CalendarRange size={15} /><select value={month} onChange={event => setMonth(event.target.value)}>{months.length ? months.map(value => <option value={value} key={value}>{monthLabel(value)}</option>) : <option value={month}>{monthLabel(month)}</option>}</select></label><button type="button" className="pub-secondary-button" onClick={() => window.print()}><Printer size={15} /> PDF / Chop etish</button><button type="button" className="pub-primary-button" onClick={downloadCsv}><ArrowDownToLine size={15} /> Excel uchun CSV</button></div></header>
		<div className="pub-report-notice"><FileSpreadsheet size={16} /><span>CSV Excel’da ochiladi. PDF uchun “Chop etish” tugmasidan <b>Save as PDF</b> ni tanlang.</span><span className="pub-demo-tag"><i /> Namuna ma’lumotlar</span></div>
		<section className="pub-report-summary"><article><small>BUYURTMA QIYMATI</small><strong>{formatSum(total)} <i>so‘m</i></strong><span>{filteredOrders.length} ta buyurtma</span></article><article><small>JAMI NUSXA</small><strong>{totalCopies} <i>dona</i></strong><span>Kitoblar bo‘yicha umumiy</span></article><article><small>QABUL QILINGAN TO‘LOV</small><strong>{formatSum(paid)} <i>so‘m</i></strong><span>Shu davrda qo‘lda kiritilgan</span></article><article className="pub-report-highlight"><small>DAVR</small><strong>{monthLabel(month)}</strong><span><TrendingUp size={13} /> Nashriyot faoliyati</span></article></section>
		<div className="pub-report-grid"><section className="pub-panel"><div className="pub-panel-heading"><div><span className="pub-panel-kicker">BUYURTMA HOLATI</span><h2>Bajarilish bosqichlari</h2><p>Tanlangan davrda tushgan buyurtmalar</p></div></div><div className="pub-report-stages">{statusRows.map(({ status, count }) => <div key={status}><span className={`pub-report-stage-dot stage-${status}`} /><span>{STATUS_LABEL[status]}</span><b>{count}<i> ta</i></b><span className="pub-report-progress"><i className={`stage-${status}`} style={{ width: `${filteredOrders.length ? (count / filteredOrders.length) * 100 : 0}%` }} /></span></div>)}</div></section><section className="pub-panel"><div className="pub-panel-heading"><div><span className="pub-panel-kicker">TOP NASHRLAR</span><h2>Talab reytingi</h2><p>Buyurtma nusxalari bo‘yicha</p></div></div><div className="pub-report-book-list">{topBooks.slice(0, 5).map((item, index) => <article key={item.book.id}><span>0{index + 1}</span><strong>{item.book.title}<small>{item.book.category}</small></strong><b>{item.quantity}<i> nusxa</i></b></article>)}{!topBooks.length && <p className="pub-empty">Bu davrda kitob buyurtmasi yo‘q.</p>}</div></section><section className="pub-panel pub-report-branch-panel"><div className="pub-panel-heading"><div><span className="pub-panel-kicker">FILIAL TAQSIMOTI</span><h2>Buyurtmalar manbasi</h2><p>Buyurtma qiymati filiallar kesimida</p></div></div><div className="pub-report-branch-list">{byBranch.map((item, index) => <article key={item.branch}><span className={`pub-report-branch-mark mark-${index % 4}`}>{item.branch.slice(0, 1)}</span><span><strong>{item.branch}</strong><small>{item.count} ta buyurtma</small></span><b>{formatSum(item.total)} <i>so‘m</i></b></article>)}{!byBranch.length && <p className="pub-empty">Bu davrda buyurtma yo‘q.</p>}</div></section></div>
	</div>
}
