import { useState, type FormEvent } from 'react'
import { ArrowDownToLine, ArrowUpFromLine, BookCheck, Boxes, PackageX, Search, SlidersHorizontal, UserRoundCheck } from 'lucide-react'

import { useBookflow } from '../useBookflow'
import { formatSum, stockOf, totalStock } from '../selectors'
import { BookCell, Modal, PageHead } from '../ui'
import { LineTabs, SortTh } from '../controls'
import { useSort } from '../hooks'
import { fmtDateTime } from '../format'

type Tab = 'all' | 'have' | 'none'

const MOVEMENT = {
	shipment_in: { label: 'Ombordan keldi', icon: ArrowDownToLine, tone: 'ok' },
	print_in: { label: 'Kirim', icon: ArrowDownToLine, tone: 'ok' },
	handed_out: { label: 'O‘quvchiga berildi', icon: ArrowUpFromLine, tone: 'warn' },
	shipment_out: { label: 'Yuborildi', icon: ArrowUpFromLine, tone: 'warn' },
	adjust: { label: 'Tuzatish', icon: SlidersHorizontal, tone: 'info' },
} as const

export default function BranchStock() {
	const { state, branchId, actions, report } = useBookflow()
	const [tab, setTab] = useState<Tab>('all')
	const [query, setQuery] = useState('')
	const [giving, setGiving] = useState<string | null>(null)
	const [quantity, setQuantity] = useState('')
	const [note, setNote] = useState('')

	const all = state.books.map(book => ({ book, have: stockOf(state, branchId, book.id) }))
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

	async function submit(event: FormEvent) {
		event.preventDefault()
		if (giving && await report(actions.handOut(branchId, giving, Number(quantity), note), 'Berilgan kitob yozib qo‘yildi.')) {
			setGiving(null)
			setQuantity('')
			setNote('')
		}
	}

	return <div className="bf-view">
		<PageHead title="Mavjud kitoblar" sub={`${totalStock(state, branchId)} dona · ${formatSum(worth)} so‘m`} />

		<LineTabs value={tab} onChange={setTab} tabs={[
			{ key: 'all', label: 'Hammasi', icon: Boxes, count: all.length },
			{ key: 'have', label: 'Mavjud', icon: BookCheck, count: all.filter(row => row.have > 0).length },
			{ key: 'none', label: 'Tugagan', icon: PackageX, count: all.filter(row => row.have === 0).length },
		]} />

		<div className="bf-toolbar">
			<label className="bf-search"><Search size={13} /><input type="search" placeholder="Kitob nomi yoki turi" value={query} onChange={event => setQuery(event.target.value)} aria-label="Qidirish" /></label>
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
					<td><div className="bf-level"><span><i className={have === 0 ? 'is-none' : have <= 3 ? 'is-low' : undefined} style={{ width: `${(have / max) * 100}%` }} /></span><b className={have === 0 ? 'bf-zero' : undefined}>{have === 0 ? 'Yo‘q' : `${have} dona`}</b></div></td>
					<td className="bf-nowrap">{formatSum(book.price)} so‘m</td>
					<td className="bf-nowrap">{formatSum(book.price * have)} so‘m</td>
					<td className="bf-col-act"><button type="button" className="bf-btn is-ghost is-quiet" disabled={have === 0} onClick={() => setGiving(book.id)}><UserRoundCheck size={12} /> O‘quvchiga berish</button></td>
				</tr>)}</tbody>
			</table>
			{rows.length === 0 && <div className="bf-empty">Kitob topilmadi.</div>}
		</div>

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
				{history.length === 0 && <div className="bf-empty">Hali harakat yo‘q.</div>}
			</div>
		</section>

		{giving && <Modal kicker="FILIALDAN CHIQIM" title="Kitobni o‘quvchiga berish" onClose={() => setGiving(null)}>
			<form onSubmit={submit}>
				<BookCell state={state} bookId={giving} extra={`Filialda ${stockOf(state, branchId, giving)} ta bor`} />
				<label className="bf-field"><span className="bf-field-label">Nechta dona</span><input required autoFocus type="number" min={1} max={stockOf(state, branchId, giving)} value={quantity} onChange={event => setQuantity(event.target.value)} /></label>
				<label className="bf-field"><span className="bf-field-label">Kimga / izoh <span className="bf-optional">(ixtiyoriy)</span></span><input value={note} onChange={event => setNote(event.target.value)} maxLength={120} placeholder="Masalan, IELTS-12 guruhi" /></label>
				<footer className="bf-modal-foot">
					<button type="button" className="bf-btn is-ghost" onClick={() => setGiving(null)}>Bekor qilish</button>
					<button type="submit" className="bf-btn"><UserRoundCheck size={14} /> Yozib qo‘yish</button>
				</footer>
			</form>
		</Modal>}
	</div>
}
