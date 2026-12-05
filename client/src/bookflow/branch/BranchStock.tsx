import { useState, type FormEvent } from 'react'
import { UserRoundCheck } from 'lucide-react'

import { useBookflow } from '../useBookflow'
import { formatSum, stockOf, totalStock } from '../selectors'
import { BookCell, Modal, PageHead, Pill } from '../ui'
import { fmtDateTime } from '../format'

const MOVEMENT_LABEL = { shipment_in: 'Ombordan keldi', handed_out: 'O‘quvchiga berildi', adjust: 'Tuzatish', shipment_out: 'Yuborildi', print_in: 'Kirim' } as const

export default function BranchStock() {
	const { state, branchId, actions, report } = useBookflow()
	const [giving, setGiving] = useState<string | null>(null)
	const [quantity, setQuantity] = useState('')
	const [note, setNote] = useState('')
	const rows = state.books.map(book => ({ book, quantity: stockOf(state, branchId, book.id) }))
	const history = state.movements.filter(item => item.locationId === branchId).slice(0, 12)

	function submit(event: FormEvent) {
		event.preventDefault()
		if (giving && report(actions.handOut(branchId, giving, Number(quantity), note), 'Berilgan kitob yozib qo‘yildi.')) {
			setGiving(null)
			setQuantity('')
			setNote('')
		}
	}

	return <div className="pub-view">
		<PageHead title="Mavjud kitoblar" sub={`Filialda hozir ${totalStock(state, branchId)} dona kitob bor. Har bir kirim va chiqim yozib boriladi.`} />

		<section className="pub-card">
			<div className="pub-table-wrap">
				<table className="pub-data-table">
					<thead><tr><th>KITOB</th><th>QOLDIQ</th><th>NARXI</th><th>QIYMATI</th><th /></tr></thead>
					<tbody>{rows.map(({ book, quantity: have }) => <tr key={book.id}>
						<td><BookCell state={state} bookId={book.id} /></td>
						<td>{have > 0 ? <b>{have} dona</b> : <span className="bf-zero">Yo‘q</span>}</td>
						<td>{formatSum(book.price)} so‘m</td>
						<td>{formatSum(book.price * have)} so‘m</td>
						<td><button type="button" className="pub-table-action" disabled={have === 0} onClick={() => setGiving(book.id)}>O‘quvchiga berish</button></td>
					</tr>)}</tbody>
				</table>
			</div>
		</section>

		<section className="pub-card">
			<header className="pub-card-head"><div><span className="pub-card-kicker">HARAKATLAR TARIXI</span><h2 className="pub-card-title">Kitob qayerdan keldi, qayerga ketdi</h2></div></header>
			<div className="bf-list">
				{history.map(item => <div className="bf-item" key={item.id}>
					<div className="bf-item-main"><BookCell state={state} bookId={item.bookId} extra={item.note} /></div>
					<div className="bf-item-side"><small>{fmtDateTime(item.at)}</small><Pill tone={item.delta > 0 ? 'ok' : 'warn'}>{MOVEMENT_LABEL[item.kind]} · {item.delta > 0 ? '+' : ''}{item.delta}</Pill></div>
				</div>)}
				{history.length === 0 && <div className="pub-empty">Hali harakat yo‘q.</div>}
			</div>
		</section>

		{giving && <Modal kicker="FILIALDAN CHIQIM" title="Kitobni o‘quvchiga berish" onClose={() => setGiving(null)}>
			<form onSubmit={submit}>
				<BookCell state={state} bookId={giving} extra={`Filialda ${stockOf(state, branchId, giving)} ta bor`} />
				<label className="pub-field"><span className="pub-field-label">Nechta dona</span><input required autoFocus type="number" min={1} max={stockOf(state, branchId, giving)} value={quantity} onChange={event => setQuantity(event.target.value)} /></label>
				<label className="pub-field"><span className="pub-field-label">Kimga / izoh <span className="pub-optional">(ixtiyoriy)</span></span><input value={note} onChange={event => setNote(event.target.value)} maxLength={120} placeholder="Masalan, IELTS-12 guruhi" /></label>
				<footer className="pub-modal-foot">
					<button type="button" className="pub-btn is-ghost" onClick={() => setGiving(null)}>Bekor qilish</button>
					<button type="submit" className="pub-btn"><UserRoundCheck size={15} /> Yozib qo‘yish</button>
				</footer>
			</form>
		</Modal>}
	</div>
}
