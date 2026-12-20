import { useState } from 'react'
import { ArrowDownToLine, ArrowUpFromLine, BookCheck, Boxes, CircleDollarSign, PackageX, Search, SlidersHorizontal, UserRoundCheck } from 'lucide-react'

import { useBookflow } from '../useBookflow'
import { formatSum, stockOf, totalStock } from '../selectors'
import { BookCell, Kpi, PageHead } from '../ui'
import { LineTabs, SortTh } from '../controls'
import { useSort } from '../hooks'
import { fmtDateTime } from '../format'
import HandOutDialog from './HandOutDialog'

type Tab = 'all' | 'have' | 'none'

const MOVEMENT = {
	shipment_in: { label: 'Ombordan keldi', icon: ArrowDownToLine, tone: 'ok' },
	print_in: { label: 'Kirim', icon: ArrowDownToLine, tone: 'ok' },
	handed_out: { label: 'Öquvçiga berildi', icon: ArrowUpFromLine, tone: 'warn' },
	shipment_out: { label: 'Yuborildi', icon: ArrowUpFromLine, tone: 'warn' },
	adjust: { label: 'Tuzatiş', icon: SlidersHorizontal, tone: 'info' },
} as const

export default function BranchStock() {
	const { state, branchId } = useBookflow()
	const [picked, setTab] = useState<Tab | null>(null)
	const [query, setQuery] = useState('')
	const [giving, setGiving] = useState<string | null>(null)

	const all = state.books.map(book => ({ book, have: stockOf(state, branchId, book.id) }))
	// Kitob bor bo'lsa, avval faqat mavjudlari ko'rsatiladi (tugaganlar ro'yxatni to'ldirib yubormasin).
	const tab: Tab = picked ?? (all.some(row => row.have > 0) ? 'have' : 'all')
	const needle = query.trim().toLowerCase()
	const filtered = all.filter(({ book, have }) => (tab === 'all' || (tab === 'have' ? have > 0 : have === 0)) && (!needle || book.title.toLowerCase().includes(needle) || book.category.toLowerCase().includes(needle)))
	const { sorted: rows, sort, toggle } = useSort(filtered, {
		title: row => row.book.title,
		have: row => row.have,
		price: row => row.book.price,
		value: row => row.book.price * row.have,
	}, { key: 'have', dir: 'desc' })
	const max = Math.max(1, ...all.map(row => row.have))
	const history = state.movements.filter(item => item.locationId === branchId).slice(0, 10)
	const worth = all.reduce((sum, { book, have }) => sum + book.price * have, 0)

	return <div className="bf-view">
		<PageHead icon={Boxes} title="Mavjud kitoblar" />

		<div className="bf-two">
			<section className="bf-panel">
				<header className="bf-panel-head"><h2>Harakatlar tarixi</h2><span className="bf-faint">Kitob qayerdan keldi, qayerga ketdi</span></header>
				<div className="bf-table-wrap">
					<table className="bf-data-table is-flush">
						<thead><tr><th>Vaqt</th><th>Kitob</th><th>Harakat</th><th>Soni</th><th>Izoh</th></tr></thead>
						<tbody>{history.map(item => {
							const meta = MOVEMENT[item.kind]
							const Icon = meta.icon
							return <tr key={item.id}>
								<td className="bf-nowrap">{fmtDateTime(item.at)}</td>
								<td><BookCell state={state} bookId={item.bookId} extra="" /></td>
								<td><span className={`bf-status is-${meta.tone}`}><i className={`bf-sicon is-${meta.tone}`}><Icon size={10} strokeWidth={3} /></i>{meta.label}</span></td>
								<td className={item.delta > 0 ? 'bf-plus' : 'bf-minus'}>{item.delta > 0 ? '+' : ''}{item.delta}</td>
								<td className="bf-cell-books">{item.note || '—'}</td>
							</tr>
						})}</tbody>
					</table>
					{history.length === 0 && <div className="bf-empty">Hali harakat yöq.</div>}
				</div>
			</section>
			<div className="bf-kpi-stack" aria-label="Qoldiq körsatkiçlari">
				<Kpi hero label="FILIALDAGI KITOB" value={totalStock(state, branchId)} unit="dona" icon={<Boxes size={14} />} foot={<>{all.filter(row => row.have > 0).length} xil kitob mavjud</>} />
				<Kpi label="QIYMATI" value={formatSum(worth)} unit="söm" icon={<CircleDollarSign size={14} />} foot={<>{all.filter(row => row.have === 0).length} xil kitob tugagan</>} />
			</div>
		</div>

		<LineTabs value={tab} onChange={setTab} tabs={[
			{ key: 'all', label: 'Hammasi', icon: Boxes, count: all.length },
			{ key: 'have', label: 'Mavjud', icon: BookCheck, count: all.filter(row => row.have > 0).length },
			{ key: 'none', label: 'Tugagan', icon: PackageX, count: all.filter(row => row.have === 0).length },
		]} />

		<div className="bf-toolbar">
			<label className="bf-search"><Search size={13} /><input type="search" placeholder="Kitob nomi yoki turi" value={query} onChange={event => setQuery(event.target.value)} aria-label="Qidiriş" /></label>
		</div>

		<div className="bf-table-wrap">
			<table className="bf-data-table">
				<thead><tr>
					<SortTh id="title" label="Kitob" sort={sort} onSort={toggle} />
					<SortTh id="have" label="Qoldiq" sort={sort} onSort={toggle} />
					<SortTh id="price" label="Narxi" sort={sort} onSort={toggle} />
					<SortTh id="value" label="Qiymati" sort={sort} onSort={toggle} />
					<th className="bf-col-act"><span className="bf-sr">Amallar</span></th>
				</tr></thead>
				<tbody>{rows.map(({ book, have }) => <tr key={book.id}>
					<td><BookCell state={state} bookId={book.id} /></td>
					<td><div className="bf-level"><span><i className={have === 0 ? 'is-none' : have <= 3 ? 'is-low' : undefined} style={{ width: `${(have / max) * 100}%` }} /></span><b className={have === 0 ? 'bf-zero' : undefined}>{have === 0 ? 'Yöq' : `${have} dona`}</b></div></td>
					<td className="bf-nowrap">{formatSum(book.price)} söm</td>
					<td className="bf-nowrap">{formatSum(book.price * have)} söm</td>
					<td className="bf-col-act">{have > 0 && <button type="button" className="bf-btn is-ghost is-quiet" onClick={() => setGiving(book.id)}><UserRoundCheck size={12} /> Öquvçiga beriş</button>}</td>
				</tr>)}</tbody>
			</table>
			{rows.length === 0 && <div className="bf-empty">Kitob topilmadi.</div>}
		</div>

		{giving && <HandOutDialog bookId={giving} onClose={() => setGiving(null)} />}
	</div>
}
