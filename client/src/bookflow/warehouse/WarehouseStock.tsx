import { useState, type FormEvent } from 'react'
import { PencilLine } from 'lucide-react'

import { useBookflow } from '../useBookflow'
import { formatSum, stockOf, totalStock } from '../selectors'
import { WAREHOUSE } from '../types'
import { BookCell, Modal, PageHead, Pill } from '../ui'
import { fmtDateTime } from '../format'

type Tab = 'warehouse' | 'branches' | 'history'
const KIND_LABEL = { shipment_out: 'Filialga yuborildi', shipment_in: 'Ombordan keldi', print_in: 'Tipografiyadan keldi', handed_out: 'O‘quvchiga berildi', adjust: 'Tuzatish' } as const

export default function WarehouseStock() {
	const { state, actions, report } = useBookflow()
	const [tab, setTab] = useState<Tab>('warehouse')
	const [where, setWhere] = useState('all')
	const [adjusting, setAdjusting] = useState<string | null>(null)
	const [target, setTarget] = useState('')
	const [note, setNote] = useState('')
	const places = [{ id: WAREHOUSE, name: 'Markaziy ombor' }, ...state.branches]
	const nameOf = (id: string) => places.find(place => place.id === id)?.name ?? id
	const history = state.movements.filter(item => where === 'all' || item.locationId === where).slice(0, 60)

	function submit(event: FormEvent) {
		event.preventDefault()
		if (adjusting && report(actions.adjustStock(WAREHOUSE, adjusting, Number(target), note), 'Qoldiq yangilandi.')) {
			setAdjusting(null)
			setNote('')
		}
	}

	return <div className="pub-view">
		<PageHead title="Ombor va filiallar" sub="Qaysi kitob qayerda, nechta ekani — markaziy omborda ham, har bir filialda ham." />

		<div className="bf-tabs" role="tablist">
			{([['warehouse', 'Markaziy ombor'], ['branches', 'Filiallardagi kitoblar'], ['history', 'Harakatlar tarixi']] as const).map(([key, label]) => <button key={key} type="button" role="tab" aria-selected={tab === key} className={`bf-tab${tab === key ? ' is-active' : ''}`} onClick={() => setTab(key)}>{label}</button>)}
		</div>

		{tab === 'warehouse' && <section className="pub-card">
			<div className="pub-table-wrap">
				<table className="pub-data-table">
					<thead><tr><th>KITOB</th><th>OMBORDA</th><th>NARXI</th><th>QIYMATI</th><th /></tr></thead>
					<tbody>{state.books.map(book => {
						const have = stockOf(state, WAREHOUSE, book.id)
						return <tr key={book.id}>
							<td><BookCell state={state} bookId={book.id} /></td>
							<td>{have > 0 ? <b>{have} dona</b> : <span className="bf-short">Tugagan</span>}</td>
							<td>{formatSum(book.price)} so‘m</td>
							<td>{formatSum(book.price * have)} so‘m</td>
							<td><button type="button" className="pub-table-action" onClick={() => { setAdjusting(book.id); setTarget(String(have)) }}><PencilLine size={13} /> Tuzatish</button></td>
						</tr>
					})}</tbody>
					<tfoot><tr><td>Jami</td><td>{totalStock(state, WAREHOUSE)} dona</td><td /><td>{formatSum(state.books.reduce((sum, book) => sum + book.price * stockOf(state, WAREHOUSE, book.id), 0))} so‘m</td><td /></tr></tfoot>
				</table>
			</div>
		</section>}

		{tab === 'branches' && <section className="pub-card">
			<div className="pub-table-wrap">
				<table className="pub-data-table bf-matrix">
					<thead><tr><th>KITOB</th><th>OMBOR</th>{state.branches.map(branch => <th key={branch.id}>{branch.name.toUpperCase()}</th>)}<th>JAMI</th></tr></thead>
					<tbody>{state.books.map(book => {
						const cells = places.map(place => stockOf(state, place.id, book.id))
						return <tr key={book.id}>
							<td><BookCell state={state} bookId={book.id} /></td>
							{cells.map((value, index) => <td key={places[index].id} className={value === 0 ? 'bf-zero' : undefined}>{value || '—'}</td>)}
							<td><b>{cells.reduce((sum, value) => sum + value, 0)}</b></td>
						</tr>
					})}</tbody>
					<tfoot><tr><td>Jami</td>{places.map(place => <td key={place.id}>{totalStock(state, place.id)}</td>)}<td>{places.reduce((sum, place) => sum + totalStock(state, place.id), 0)}</td></tr></tfoot>
				</table>
			</div>
		</section>}

		{tab === 'history' && <section className="pub-card">
			<header className="pub-card-head">
				<div><span className="pub-card-kicker">KIRIM VA CHIQIM</span><h2 className="pub-card-title">Kitob harakatlari</h2><p className="pub-card-sub">Hech narsa izsiz yo‘qolmaydi: har bir o‘zgarish shu yerda qoladi.</p></div>
				<select className="pub-select" value={where} onChange={event => setWhere(event.target.value)} aria-label="Joy bo‘yicha filtr"><option value="all">Hamma joy</option>{places.map(place => <option key={place.id} value={place.id}>{place.name}</option>)}</select>
			</header>
			<div className="bf-list">
				{history.map(item => <div className="bf-item" key={item.id}>
					<div className="bf-item-main"><BookCell state={state} bookId={item.bookId} extra={`${nameOf(item.locationId)} · ${item.note}`} /></div>
					<div className="bf-item-side"><small>{fmtDateTime(item.at)}</small><Pill tone={item.delta > 0 ? 'ok' : 'warn'}>{KIND_LABEL[item.kind]} · {item.delta > 0 ? '+' : ''}{item.delta}</Pill></div>
				</div>)}
				{history.length === 0 && <div className="pub-empty">Harakat yo‘q.</div>}
			</div>
		</section>}

		{adjusting && <Modal kicker="INVENTARIZATSIYA" title="Ombor qoldig‘ini tuzatish" onClose={() => setAdjusting(null)}>
			<form onSubmit={submit}>
				<BookCell state={state} bookId={adjusting} extra={`Tizimda ${stockOf(state, WAREHOUSE, adjusting)} ta`} />
				<label className="pub-field"><span className="pub-field-label">Haqiqiy qoldiq (dona)</span><input required autoFocus type="number" min={0} value={target} onChange={event => setTarget(event.target.value)} /></label>
				<label className="pub-field"><span className="pub-field-label">Sabab</span><input value={note} onChange={event => setNote(event.target.value)} maxLength={120} placeholder="Masalan, sanoqdan so‘ng aniqlandi" /></label>
				<footer className="pub-modal-foot">
					<button type="button" className="pub-btn is-ghost" onClick={() => setAdjusting(null)}>Bekor qilish</button>
					<button type="submit" className="pub-btn">Saqlash</button>
				</footer>
			</form>
		</Modal>}
	</div>
}
