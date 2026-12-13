import { useMemo, useState } from 'react'
import { ArrowDownToLine, Banknote, BookCopy, CalendarRange, FileBarChart, ReceiptText } from 'lucide-react'

import { SelectCtl } from '../bookflow/controls'
import { Kpi, PageHead } from '../bookflow/ui'
import { usePublisherData } from './PublisherDataContext'
import { ORDER_STAGES, STATUS_LABEL, formatSum, orderCopies, orderTotal } from './orderStatus'
import { STATUS_ICON, STATUS_TONE } from './stages'

const MONTHS = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr']

function monthLabel(value: string) {
	const [year, month] = value.split('-')
	return `${MONTHS[Number(month) - 1]} ${year}`
}

export default function ReportsPage() {
	const { orders, payments, books, demo } = usePublisherData()
	const months = [...new Set(orders.map(order => order.createdAt.slice(0, 7)))].sort().reverse()
	const [month, setMonth] = useState(months[0] ?? new Date().toISOString().slice(0, 7))
	const filtered = useMemo(() => orders.filter(order => order.createdAt.startsWith(month)), [orders, month])
	const total = filtered.reduce((sum, order) => sum + orderTotal(order), 0)
	const copies = filtered.reduce((sum, order) => sum + orderCopies(order), 0)
	const paid = payments.filter(payment => payment.date.startsWith(month)).reduce((sum, payment) => sum + payment.amount, 0)
	const statusRows = ORDER_STAGES.map(status => ({ status, count: filtered.filter(order => order.status === status).length }))
	const topBooks = books.map(book => ({ book, quantity: filtered.reduce((sum, order) => sum + order.lines.filter(line => line.bookId === book.id).reduce((count, line) => count + line.quantity, 0), 0) })).filter(item => item.quantity > 0).sort((a, b) => b.quantity - a.quantity)
	const topMax = Math.max(...topBooks.map(item => item.quantity), 1)
	const byBranch = [...new Set(filtered.map(order => order.branch))].map(branch => {
		const mine = filtered.filter(order => order.branch === branch)
		return { branch, count: mine.length, total: mine.reduce((sum, order) => sum + orderTotal(order), 0) }
	}).sort((a, b) => b.total - a.total)
	const branchMax = Math.max(...byBranch.map(item => item.total), 1)

	function downloadCsv() {
		const rows = [
			['Buyurtma raqami', 'O‘quvchi', 'Filial', 'Sana', 'Holat', 'Nusxa', 'Summa', 'To‘langan', 'Qoldiq'],
			...filtered.map(order => [order.number, order.studentName, order.branch, order.createdAt, STATUS_LABEL[order.status], String(orderCopies(order)), String(orderTotal(order)), String(order.paid ?? 0), String(Math.max(orderTotal(order) - (order.paid ?? 0), 0))]),
		]
		const csv = `\uFEFF${rows.map(row => row.map(value => `"${String(value).replaceAll('"', '""')}"`).join(';')).join('\r\n')}`
		const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
		const anchor = document.createElement('a')
		anchor.href = url
		anchor.download = `today-press-${month}.csv`
		anchor.click()
		URL.revokeObjectURL(url)
	}

	return <div className="bf-view">
		<PageHead icon={FileBarChart} title="Hisobotlar" sub={`${monthLabel(month)} · ${filtered.length} ta buyurtma${demo ? ' · namuna ma’lumotlar' : ''}`}>
			<SelectCtl icon={CalendarRange} label="Davr" value={month} onChange={setMonth} options={(months.length ? months : [month]).map(value => ({ value, label: monthLabel(value) }))} />
			<button type="button" className="bf-btn" onClick={downloadCsv}><ArrowDownToLine size={14} /> Excel</button>
		</PageHead>

		<section className="bf-kpis" aria-label="Davr ko‘rsatkichlari">
			<Kpi hero label="BUYURTMA QIYMATI" value={formatSum(total)} unit="so‘m" icon={<ReceiptText size={14} />} foot={<>{filtered.length} ta buyurtma</>} />
			<Kpi label="JAMI NUSXA" value={copies} unit="dona" icon={<BookCopy size={14} />} foot={<>Kitoblar bo‘yicha umumiy</>} />
			<Kpi label="QABUL QILINGAN TO‘LOV" value={formatSum(paid)} unit="so‘m" icon={<Banknote size={14} />} foot={<>Shu davrda kiritilgan</>} />
		</section>

		<div className="bf-two is-even">
			<section className="bf-panel">
				<header className="bf-panel-head"><h2>Bajarilish bosqichlari</h2><span className="bf-faint">tanlangan davr</span></header>
				<div className="pp-rows">{statusRows.map(({ status, count }) => {
					const Icon = STATUS_ICON[status]
					return <div className="pp-row-line" key={status}>
						<i className={`bf-sicon is-${STATUS_TONE[status]}`}><Icon size={11} strokeWidth={3} /></i>
						<span>{STATUS_LABEL[status]}</span>
						<span className="pp-bar"><i style={{ width: `${filtered.length ? (count / filtered.length) * 100 : 0}%` }} /></span>
						<b>{count}</b>
					</div>
				})}</div>
			</section>

			<section className="bf-panel">
				<header className="bf-panel-head"><h2>Talab reytingi</h2><span className="bf-faint">nusxalar bo‘yicha</span></header>
				<div className="pp-rows">{topBooks.slice(0, 6).map((item, index) => <div className="pp-rank" key={item.book.id}>
					<em>{index + 1}</em>
					<span className="bf-book"><span className="bf-cover" style={{ background: item.book.coverColor }} aria-hidden="true">{item.book.cover.split('\n')[0].slice(0, 8)}</span><span><strong>{item.book.title}</strong><small>{item.book.category}</small></span></span>
					<span className="pp-bar"><i style={{ width: `${(item.quantity / topMax) * 100}%` }} /></span>
					<b>{item.quantity}<small> nusxa</small></b>
				</div>)}{topBooks.length === 0 && <div className="bf-empty">Bu davrda kitob buyurtmasi yo‘q.</div>}</div>
			</section>
		</div>

		<section className="bf-panel">
			<header className="bf-panel-head"><h2>Filiallar kesimida</h2><span className="bf-faint">buyurtma qiymati</span></header>
			<div className="pp-rows">{byBranch.map(item => <div className="pp-rank" key={item.branch}>
				<em>{item.branch.slice(0, 1)}</em>
				<span className="bf-book"><span><strong>{item.branch}</strong><small>{item.count} ta buyurtma</small></span></span>
				<span className="pp-bar"><i style={{ width: `${(item.total / branchMax) * 100}%` }} /></span>
				<b>{formatSum(item.total)}<small> so‘m</small></b>
			</div>)}{byBranch.length === 0 && <div className="bf-empty">Bu davrda buyurtma yo‘q.</div>}</div>
		</section>
	</div>
}
