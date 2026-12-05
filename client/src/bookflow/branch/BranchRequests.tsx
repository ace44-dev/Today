import { useState, type FormEvent } from 'react'
import { PackageCheck, Plus, Send } from 'lucide-react'

import { useBookflow } from '../useBookflow'
import { countCopies, outstandingLines, REQUEST_STATE_LABEL, requestState, shippedQuantity, stockOf } from '../selectors'
import type { BookRequest } from '../types'
import { BookCell, LinesEditor, Modal, PageHead, Pill } from '../ui'
import { fmtDate, fmtDateTime, REQUEST_TONE, summarize, valuesToLines } from '../format'

type Filter = 'active' | 'closed' | 'all'

export default function BranchRequests() {
	const { state, branchId, actions, report } = useBookflow()
	const [filter, setFilter] = useState<Filter>('active')
	const [creating, setCreating] = useState(false)
	const [values, setValues] = useState<Record<string, string>>({})
	const [note, setNote] = useState('')
	const [detail, setDetail] = useState<BookRequest | null>(null)

	const mine = state.requests.filter(item => item.branchId === branchId)
	const isActive = (item: BookRequest) => !['closed', 'cancelled'].includes(requestState(item, state))
	const shown = mine.filter(item => (filter === 'all' ? true : filter === 'active' ? isActive(item) : !isActive(item)))
	const lines = valuesToLines(values)

	function submit(event: FormEvent) {
		event.preventDefault()
		if (report(actions.createRequest(branchId, lines, note), 'So‘rov ombor mudiriga yuborildi.')) {
			setCreating(false)
			setValues({})
			setNote('')
		}
	}

	return <div className="pub-view">
		<PageHead title="Kitob so‘rovlari" sub="Kerakli kitobni ombor mudiridan so‘rang. Omborda bo‘lsa darhol yuboriladi, bo‘lmasa tipografiyaga buyurtma beriladi.">
			<button type="button" className="pub-btn" onClick={() => setCreating(true)}><Plus size={15} /> Yangi so‘rov</button>
		</PageHead>

		<div className="bf-tabs" role="tablist">
			{([['active', 'Faol'], ['closed', 'Yopilgan'], ['all', 'Hammasi']] as const).map(([key, label]) => <button key={key} type="button" role="tab" aria-selected={filter === key} className={`bf-tab${filter === key ? ' is-active' : ''}`} onClick={() => setFilter(key)}>{label}<b>{mine.filter(item => (key === 'all' ? true : key === 'active' ? isActive(item) : !isActive(item))).length}</b></button>)}
		</div>

		<section className="pub-card">
			<div className="bf-list">
				{shown.map(item => {
					const status = requestState(item, state)
					const requested = countCopies(item.lines)
					const sent = item.lines.reduce((sum, line) => sum + Math.min(shippedQuantity(item, state.shipments, line.bookId), line.quantity), 0)
					const incoming = state.shipments.filter(ship => ship.requestId === item.id && !ship.receivedAt)
					return <div className="bf-item" key={item.id}>
						<div className="bf-item-main">
							<strong>{item.number} <Pill tone={REQUEST_TONE[status]}>{REQUEST_STATE_LABEL[status]}</Pill></strong>
							<small>{summarize(state, item.lines, 3)}</small>
							<small>{fmtDateTime(item.createdAt)}{item.note ? ` · ${item.note}` : ''}</small>
							<div className="bf-progress" aria-label={`${sent} / ${requested} dona yuborilgan`}><span><i style={{ width: `${Math.min(100, (sent / Math.max(requested, 1)) * 100)}%` }} /></span><small>{sent} / {requested} dona yuborilgan</small></div>
						</div>
						<div className="bf-item-side">
							{incoming.map(ship => <button key={ship.id} type="button" className="pub-btn is-quiet" onClick={() => report(actions.receiveShipment(ship.id), `${ship.number} qabul qilindi.`)}><PackageCheck size={14} /> {ship.number} — qabul qildim</button>)}
							{status === 'new' && <button type="button" className="pub-btn is-ghost is-quiet bf-btn-danger" onClick={() => report(actions.cancelRequest(item.id), 'So‘rov bekor qilindi.')}>Bekor qilish</button>}
							<button type="button" className="pub-btn is-ghost is-quiet" onClick={() => setDetail(item)}>Batafsil</button>
						</div>
					</div>
				})}
				{shown.length === 0 && <div className="pub-empty">Bu bo‘limda so‘rov yo‘q.</div>}
			</div>
		</section>

		{creating && <Modal wide kicker="OMBOR MUDIRIGA" title="Yangi kitob so‘rovi" onClose={() => setCreating(false)}>
			<form onSubmit={submit}>
				<LinesEditor state={state} values={values} onChange={setValues} hint={bookId => ({ text: `Filialda: ${stockOf(state, branchId, bookId)} ta` })} />
				<label className="pub-field"><span className="pub-field-label">Izoh <span className="pub-optional">(ixtiyoriy)</span></span><textarea value={note} onChange={event => setNote(event.target.value)} maxLength={160} placeholder="Masalan, yangi guruhlar uchun" /></label>
				<footer className="pub-modal-foot">
					<span className="bf-note">{lines.length} xil kitob · {countCopies(lines)} dona</span>
					<button type="button" className="pub-btn is-ghost" onClick={() => setCreating(false)}>Bekor qilish</button>
					<button type="submit" className="pub-btn" disabled={lines.length === 0}><Send size={15} /> So‘rovni yuborish</button>
				</footer>
			</form>
		</Modal>}

		{detail && <Modal wide kicker={fmtDate(detail.createdAt).toUpperCase()} title={detail.number} onClose={() => setDetail(null)}>
			<div style={{ padding: '22px 26px 24px' }} className="bf-detail">
				<table className="pub-data-table"><thead><tr><th>KITOB</th><th>SO‘RALDI</th><th>YUBORILDI</th><th>QOLDI</th></tr></thead><tbody>
					{detail.lines.map(line => {
						const sent = shippedQuantity(detail, state.shipments, line.bookId)
						return <tr key={line.bookId}><td><BookCell state={state} bookId={line.bookId} /></td><td>{line.quantity}</td><td>{sent}</td><td>{Math.max(line.quantity - sent, 0)}</td></tr>
					})}
				</tbody></table>
				<ul className="bf-timeline">
					<li><strong>So‘rov yuborildi</strong><small>{fmtDateTime(detail.createdAt)}</small></li>
					{state.printOrders.filter(order => detail.printOrderIds.includes(order.id)).map(order => <li key={order.id}><strong>Tipografiyaga buyurtma: {order.number}</strong><small>{summarize(state, order.lines)}{order.receivedAt ? ' · omborga keldi' : ''}</small></li>)}
					{state.shipments.filter(ship => ship.requestId === detail.id).map(ship => <li key={ship.id}><strong>{ship.number} yuborildi</strong><small>{summarize(state, ship.lines)} · {fmtDateTime(ship.shippedAt)}{ship.receivedAt ? ` · qabul qilindi ${fmtDateTime(ship.receivedAt)}` : ' · qabul kutilmoqda'}</small></li>)}
				</ul>
				{outstandingLines(detail, state.shipments).length > 0 && !detail.cancelled && <p className="bf-note">Yuborilmagan qism ombor mudirida: kitob kelishi bilan yuboriladi.</p>}
			</div>
		</Modal>}
	</div>
}
