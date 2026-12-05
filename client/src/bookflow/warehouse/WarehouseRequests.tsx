import { useState } from 'react'
import { Printer, Send } from 'lucide-react'

import { useBookflow } from '../useBookflow'
import { addDays, branchName, countCopies, isoDate, outstandingLines, REQUEST_STATE_LABEL, requestState, shippedQuantity, stockOf } from '../selectors'
import { WAREHOUSE, type BookRequest, type RequestState } from '../types'
import { BookCell, Modal, PageHead, Pill } from '../ui'
import { fmtDate, fmtDateTime, REQUEST_TONE, summarize, valuesToLines } from '../format'

type Filter = 'action' | 'ordered' | 'shipped' | 'closed' | 'all'
const FILTERS: { key: Filter; label: string; match: (status: RequestState) => boolean }[] = [
	{ key: 'action', label: 'Ko‘rib chiqish kerak', match: status => status === 'new' || status === 'partial' },
	{ key: 'ordered', label: 'Tipografiyada', match: status => status === 'ordered' },
	{ key: 'shipped', label: 'Yo‘lda', match: status => status === 'shipped' },
	{ key: 'closed', label: 'Yopilgan', match: status => status === 'closed' || status === 'cancelled' },
	{ key: 'all', label: 'Hammasi', match: () => true },
]

export default function WarehouseRequests() {
	const { state, now, actions, report } = useBookflow()
	const [filter, setFilter] = useState<Filter>('action')
	const [openId, setOpenId] = useState<string | null>(null)
	const [ship, setShip] = useState<Record<string, string>>({})
	const [print, setPrint] = useState<Record<string, string>>({})
	const [due, setDue] = useState('')
	const active = state.requests.find(item => item.id === openId) ?? null
	const statusOf = (item: BookRequest) => requestState(item, state)
	const shown = state.requests.filter(item => FILTERS.find(entry => entry.key === filter)!.match(statusOf(item)))

	/** Ochilganda: omborda borini yuborishga, yetmaganini tipografiyaga to'ldirib qo'yamiz. */
	function open(request: BookRequest) {
		const left = outstandingLines(request, state.shipments)
		const queued = (bookId: string) => state.printOrders
			.filter(order => request.printOrderIds.includes(order.id) && !order.receivedAt)
			.reduce((sum, order) => sum + order.lines.filter(line => line.bookId === bookId).reduce((s, line) => s + line.quantity, 0), 0)
		const nextShip: Record<string, string> = {}
		const nextPrint: Record<string, string> = {}
		for (const line of left) {
			const have = stockOf(state, WAREHOUSE, line.bookId)
			const give = Math.min(line.quantity, have)
			if (give > 0) nextShip[line.bookId] = String(give)
			const missing = line.quantity - have - queued(line.bookId)
			if (missing > 0) nextPrint[line.bookId] = String(missing)
		}
		setShip(nextShip)
		setPrint(nextPrint)
		setDue(isoDate(addDays(now, state.paymentTermDays)))
		setOpenId(request.id)
	}

	const left = active ? outstandingLines(active, state.shipments) : []
	const queuedPrint = active ? state.printOrders.filter(order => active.printOrderIds.includes(order.id) && !order.receivedAt) : []
	const shipLines = valuesToLines(ship)
	const printLines = valuesToLines(print)

	return <div className="pub-view">
		<PageHead title="Filial so‘rovlari" sub="Omborda bor kitobni buyurtmasiz yuboring. Yetmagan qismini tipografiyaga buyurtma qiling — kelgach yuborasiz." />

		<div className="bf-tabs" role="tablist">
			{FILTERS.map(entry => <button key={entry.key} type="button" role="tab" aria-selected={filter === entry.key} className={`bf-tab${filter === entry.key ? ' is-active' : ''}`} onClick={() => setFilter(entry.key)}>{entry.label}<b>{state.requests.filter(item => entry.match(statusOf(item))).length}</b></button>)}
		</div>

		<section className="pub-card">
			<div className="bf-list">
				{shown.map(item => {
					const status = statusOf(item)
					const requested = countCopies(item.lines)
					const sent = item.lines.reduce((sum, line) => sum + Math.min(shippedQuantity(item, state.shipments, line.bookId), line.quantity), 0)
					const missing = outstandingLines(item, state.shipments).filter(line => stockOf(state, WAREHOUSE, line.bookId) < line.quantity)
					return <div className="bf-item" key={item.id}>
						<div className="bf-item-main">
							<strong>{branchName(state, item.branchId)} · {item.number} <Pill tone={REQUEST_TONE[status]}>{REQUEST_STATE_LABEL[status]}</Pill></strong>
							<small>{summarize(state, item.lines, 3)}</small>
							<small>{fmtDateTime(item.createdAt)}{item.note ? ` · ${item.note}` : ''}</small>
							{missing.length > 0 && !item.cancelled && ['new', 'partial', 'ordered'].includes(status) && <small className="bf-short">Omborda yetmaydi: {missing.map(line => `${state.books.find(book => book.id === line.bookId)?.title} (${stockOf(state, WAREHOUSE, line.bookId)}/${line.quantity})`).join(', ')}</small>}
							<div className="bf-progress"><span><i style={{ width: `${Math.min(100, (sent / Math.max(requested, 1)) * 100)}%` }} /></span><small>{sent} / {requested} dona yuborilgan</small></div>
						</div>
						<div className="bf-item-side">
							{['new', 'partial', 'ordered'].includes(status) && <button type="button" className="pub-btn is-quiet" onClick={() => open(item)}>Ko‘rib chiqish</button>}
						</div>
					</div>
				})}
				{shown.length === 0 && <div className="pub-empty">Bu bo‘limda so‘rov yo‘q.</div>}
			</div>
		</section>

		{active && <Modal wide kicker={`${branchName(state, active.branchId).toUpperCase()} · ${fmtDate(active.createdAt).toUpperCase()}`} title={active.number} onClose={() => setOpenId(null)}>
			<div style={{ padding: '22px 26px 24px' }} className="bf-detail">
				{active.note && <p className="bf-note">Izoh: {active.note}</p>}
				<div className="pub-table-wrap" style={{ marginTop: 0 }}>
					<table className="pub-data-table bf-matrix">
						<thead><tr><th>KITOB</th><th>QOLGAN</th><th>OMBORDA</th><th>YUBORISH</th><th>TIPOGRAFIYAGA</th></tr></thead>
						<tbody>{left.map(line => {
							const have = stockOf(state, WAREHOUSE, line.bookId)
							return <tr key={line.bookId}>
								<td><BookCell state={state} bookId={line.bookId} /></td>
								<td>{line.quantity}</td>
								<td className={have < line.quantity ? 'bf-short' : undefined}>{have}</td>
								<td><input className="bf-cell-input" type="number" min={0} max={Math.min(line.quantity, have)} value={ship[line.bookId] ?? ''} placeholder="0" onChange={event => setShip({ ...ship, [line.bookId]: event.target.value })} aria-label="Yuboriladigan soni" /></td>
								<td><input className="bf-cell-input" type="number" min={0} value={print[line.bookId] ?? ''} placeholder="0" onChange={event => setPrint({ ...print, [line.bookId]: event.target.value })} aria-label="Tipografiyaga buyurtma soni" /></td>
							</tr>
						})}</tbody>
					</table>
				</div>
				{queuedPrint.length > 0 && <p className="bf-note">Tipografiyada: {queuedPrint.map(order => `${order.number} (${summarize(state, order.lines, 3)})`).join('; ')}. Kelgach shu yerdan yuborasiz.</p>}

				<label className="pub-field" style={{ maxWidth: 260 }}><span className="pub-field-label">Filial to‘lov muddati</span><input type="date" value={due} min={isoDate(now)} onChange={event => setDue(event.target.value)} /></label>
				<div className="bf-actions">
					<button type="button" className="pub-btn" disabled={shipLines.length === 0 || !due} onClick={() => { if (report(actions.shipRequest(active.id, shipLines, due), 'Kitoblar filialga yuborildi.')) setOpenId(null) }}><Send size={15} /> Omborda borini yuborish ({countCopies(shipLines)})</button>
					<button type="button" className="pub-btn is-ghost" disabled={printLines.length === 0} onClick={() => { if (report(actions.createPrintOrder(printLines, [active.id], `${branchName(state, active.branchId)} · ${active.number}`), 'Tipografiyaga buyurtma berildi.')) setOpenId(null) }}><Printer size={15} /> Tipografiyaga buyurtma ({countCopies(printLines)})</button>
				</div>
				<p className="bf-note">“Yuborish” omborda bor kitobni darhol jo‘natadi va filial qarziga yozadi. Yetmaganini tipografiyaga buyurtma bering — keyin yana shu so‘rovdan yuborasiz.</p>
			</div>
		</Modal>}
	</div>
}
