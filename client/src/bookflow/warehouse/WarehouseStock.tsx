import { useState, type FormEvent } from 'react'
import { ArrowDownToLine, ArrowUpFromLine, Boxes, History, PencilLine, Search, SlidersHorizontal, Store, Warehouse as WarehouseIcon } from 'lucide-react'

import { useBookflow } from '../useBookflow'
import { formatSum, stockOf, totalStock } from '../selectors'
import { WAREHOUSE } from '../types'
import { BookCell, Modal, PageHead } from '../ui'
import { LineTabs, SelectCtl, SortTh } from '../controls'
import { useSort } from '../hooks'
import { fmtDateTime } from '../format'

type Tab = 'warehouse' | 'branches' | 'history'

const KIND = {
	shipment_out: { label: 'Filialga yuborildi', icon: ArrowUpFromLine, tone: 'warn' },
	shipment_in: { label: 'Ombordan keldi', icon: ArrowDownToLine, tone: 'ok' },
	print_in: { label: 'Tipografiyadan keldi', icon: ArrowDownToLine, tone: 'ok' },
	handed_out: { label: 'O‘quvchiga berildi', icon: ArrowUpFromLine, tone: 'warn' },
	adjust: { label: 'Tuzatish', icon: SlidersHorizontal, tone: 'info' },
} as const

export default function WarehouseStock() {
	const { state, actions, report } = useBookflow()
	const [tab, setTab] = useState<Tab>('warehouse')
	const [where, setWhere] = useState('all')
	const [query, setQuery] = useState('')
	const [adjusting, setAdjusting] = useState<string | null>(null)
	const [target, setTarget] = useState('')
	const [note, setNote] = useState('')
	const places = [{ id: WAREHOUSE, name: 'Markaziy ombor' }, ...state.branches]
	const nameOf = (id: string) => places.find(place => place.id === id)?.name ?? id
	const needle = query.trim().toLowerCase()
	const books = state.books.filter(book => !needle || book.title.toLowerCase().includes(needle) || book.category.toLowerCase().includes(needle))

	const stockRows = books.map(book => ({ book, have: stockOf(state, WAREHOUSE, book.id) }))
	const { sorted: rows, sort, toggle } = useSort(stockRows, {
		title: row => row.book.title,
		have: row => row.have,
		price: row => row.book.price,
		value: row => row.book.price * row.have,
	}, { key: 'have', dir: 'asc' })
	const max = Math.max(1, ...stockRows.map(row => row.have))
	const history = state.movements.filter(item => where === 'all' || item.locationId === where).slice(0, 60)
	const worth = state.books.reduce((sum, book) => sum + book.price * stockOf(state, WAREHOUSE, book.id), 0)

	async function submit(event: FormEvent) {
		event.preventDefault()
		if (adjusting && await report(actions.adjustStock(WAREHOUSE, adjusting, Number(target), note), 'Qoldiq yangilandi.')) {
			setAdjusting(null)
			setNote('')
		}
	}

	return <div className="bf-view">
		<PageHead title="Ombor va filiallar" sub={`Omborda ${totalStock(state, WAREHOUSE)} dona · ${formatSum(worth)} so‘m`} />

		<LineTabs value={tab} onChange={setTab} tabs={[
			{ key: 'warehouse', label: 'Markaziy ombor', icon: WarehouseIcon, count: state.books.length },
			{ key: 'branches', label: 'Filiallardagi kitoblar', icon: Store, count: state.branches.length },
			{ key: 'history', label: 'Harakatlar tarixi', icon: History, count: state.movements.length },
		]} />

		{tab !== 'history' && <div className="bf-toolbar">
			<label className="bf-search"><Search size={13} /><input type="search" placeholder="Kitob nomi yoki turi" value={query} onChange={event => setQuery(event.target.value)} aria-label="Qidirish" /></label>
		</div>}

		{tab === 'warehouse' && <div className="bf-table-wrap">
			<table className="bf-data-table">
				<thead><tr>
					<SortTh id="title" label="Kitob" sort={sort} onSort={toggle} />
					<SortTh id="have" label="Omborda" sort={sort} onSort={toggle} />
					<SortTh id="price" label="Narxi" sort={sort} onSort={toggle} />
					<SortTh id="value" label="Qiymati" sort={sort} onSort={toggle} />
					<th className="bf-col-act"><span className="bf-sr">Amallar</span></th>
				</tr></thead>
				<tbody>{rows.map(({ book, have }) => <tr key={book.id}>
					<td><BookCell state={state} bookId={book.id} /></td>
					<td><div className="bf-level"><span><i className={have === 0 ? 'is-none' : have <= 10 ? 'is-low' : undefined} style={{ width: `${(have / max) * 100}%` }} /></span><b className={have === 0 ? 'bf-short' : undefined}>{have === 0 ? 'Tugagan' : `${have} dona`}</b></div></td>
					<td className="bf-nowrap">{formatSum(book.price)} so‘m</td>
					<td className="bf-nowrap">{formatSum(book.price * have)} so‘m</td>
					<td className="bf-col-act"><button type="button" className="bf-btn is-ghost is-quiet" onClick={() => { setAdjusting(book.id); setTarget(String(have)) }}><PencilLine size={12} /> Tuzatish</button></td>
				</tr>)}</tbody>
			</table>
			{rows.length === 0 && <div className="bf-empty">Kitob topilmadi.</div>}
		</div>}

		{tab === 'branches' && <div className="bf-table-wrap">
			<table className="bf-data-table bf-matrix">
				<thead><tr><th>Kitob</th>{places.map(place => <th key={place.id}>{place.name}</th>)}<th>Jami</th></tr></thead>
				<tbody>{books.map(book => {
					const cells = places.map(place => stockOf(state, place.id, book.id))
					return <tr key={book.id}>
						<td><BookCell state={state} bookId={book.id} /></td>
						{cells.map((value, index) => <td key={places[index].id} className={value === 0 ? 'bf-zero' : undefined}>{value || '—'}</td>)}
						<td><b>{cells.reduce((sum, value) => sum + value, 0)}</b></td>
					</tr>
				})}</tbody>
				<tfoot><tr><td>Jami</td>{places.map(place => <td key={place.id}>{totalStock(state, place.id)}</td>)}<td>{places.reduce((sum, place) => sum + totalStock(state, place.id), 0)}</td></tr></tfoot>
			</table>
			{books.length === 0 && <div className="bf-empty">Kitob topilmadi.</div>}
		</div>}

		{tab === 'history' && <>
			<div className="bf-toolbar">
				<SelectCtl icon={Boxes} label="Joy bo‘yicha filtr" value={where} onChange={setWhere} options={[{ value: 'all', label: 'Hamma joy' }, ...places.map(place => ({ value: place.id, label: place.name }))]} />
				<span className="bf-faint">Hech narsa izsiz yo‘qolmaydi: har bir o‘zgarish shu yerda qoladi.</span>
			</div>
			<div className="bf-table-wrap">
				<table className="bf-data-table">
					<thead><tr><th>Vaqt</th><th>Kitob</th><th>Joy</th><th>Harakat</th><th>Soni</th><th>Izoh</th></tr></thead>
					<tbody>{history.map(item => {
						const meta = KIND[item.kind]
						const Icon = meta.icon
						return <tr key={item.id}>
							<td className="bf-nowrap">{fmtDateTime(item.at)}</td>
							<td><BookCell state={state} bookId={item.bookId} extra="" /></td>
							<td className="bf-nowrap">{nameOf(item.locationId)}</td>
							<td><span className={`bf-status is-${meta.tone}`}><i className={`bf-sicon is-${meta.tone}`}><Icon size={10} strokeWidth={3} /></i>{meta.label}</span></td>
							<td className={item.delta > 0 ? 'bf-plus' : 'bf-minus'}>{item.delta > 0 ? '+' : ''}{item.delta}</td>
							<td className="bf-cell-books">{item.note || '—'}</td>
						</tr>
					})}</tbody>
				</table>
				{history.length === 0 && <div className="bf-empty">Harakat yo‘q.</div>}
			</div>
		</>}

		{adjusting && <Modal kicker="INVENTARIZATSIYA" title="Ombor qoldig‘ini tuzatish" onClose={() => setAdjusting(null)}>
			<form onSubmit={submit}>
				<BookCell state={state} bookId={adjusting} extra={`Tizimda ${stockOf(state, WAREHOUSE, adjusting)} ta`} />
				<label className="bf-field"><span className="bf-field-label">Haqiqiy qoldiq (dona)</span><input required autoFocus type="number" min={0} value={target} onChange={event => setTarget(event.target.value)} /></label>
				<label className="bf-field"><span className="bf-field-label">Sabab</span><input value={note} onChange={event => setNote(event.target.value)} maxLength={120} placeholder="Masalan, sanoqdan so‘ng aniqlandi" /></label>
				<footer className="bf-modal-foot">
					<button type="button" className="bf-btn is-ghost" onClick={() => setAdjusting(null)}>Bekor qilish</button>
					<button type="submit" className="bf-btn">Saqlash</button>
				</footer>
			</form>
		</Modal>}
	</div>
}
