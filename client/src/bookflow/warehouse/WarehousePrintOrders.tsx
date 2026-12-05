import { useState, type FormEvent } from 'react'
import { FastForward, PackageCheck, Plus, Send } from 'lucide-react'

import { STATUS_LABEL } from '../../publisher/orderStatus'
import { useBookflow } from '../useBookflow'
import { countCopies, stockOf } from '../selectors'
import { WAREHOUSE } from '../types'
import { LinesEditor, Modal, PageHead, Pill } from '../ui'
import { fmtDateTime, summarize, valuesToLines } from '../format'

export default function WarehousePrintOrders() {
	const { state, actions, report } = useBookflow()
	const [creating, setCreating] = useState(false)
	const [values, setValues] = useState<Record<string, string>>({})
	const [note, setNote] = useState('')
	const lines = valuesToLines(values)

	function submit(event: FormEvent) {
		event.preventDefault()
		if (report(actions.createPrintOrder(lines, [], note), 'Tipografiyaga buyurtma berildi.')) {
			setCreating(false)
			setValues({})
			setNote('')
		}
	}

	return <div className="pub-view">
		<PageHead title="Tipografiya buyurtmalari" sub="Omborda yetmagan kitoblar shu yerdan tipografiyaga beriladi. Tayyor bo‘lib yetkazilgach, omborga qabul qilasiz.">
			<button type="button" className="pub-btn" onClick={() => setCreating(true)}><Plus size={15} /> Zaxira uchun buyurtma</button>
		</PageHead>

		<section className="pub-card">
			<div className="bf-list">
				{state.printOrders.map(order => {
					const linked = state.requests.filter(request => order.requestIds.includes(request.id))
					const ready = order.status === 'delivered' && !order.receivedAt
					const tone = order.receivedAt ? 'ok' : order.status === 'delivered' ? 'warn' : 'info'
					return <div className="bf-item" key={order.id}>
						<div className="bf-item-main">
							<strong>{order.number} <Pill tone={tone}>{order.receivedAt ? 'Omborga qabul qilingan' : STATUS_LABEL[order.status]}</Pill></strong>
							<small>{summarize(state, order.lines, 3)} · jami {countCopies(order.lines)} dona</small>
							<small>{fmtDateTime(order.createdAt)}{linked.length ? ` · so‘rovlar: ${linked.map(request => request.number).join(', ')}` : ' · zaxira'}{order.note ? ` · ${order.note}` : ''}</small>
						</div>
						<div className="bf-item-side">
							{ready && <button type="button" className="pub-btn" onClick={() => report(actions.receivePrintOrder(order.id), `${order.number} omborga qabul qilindi.`)}><PackageCheck size={15} /> Omborga qabul qilish</button>}
							{order.status !== 'delivered' && <button type="button" className="pub-btn is-ghost is-quiet" title="Haqiqiy tizimda bosqichni tipografiya o‘zi o‘zgartiradi" onClick={() => report(actions.advancePrintOrder(order.id), 'Bosqich oldinga siljitildi (namuna).')}><FastForward size={14} /> Namuna: keyingi bosqich</button>}
						</div>
					</div>
				})}
				{state.printOrders.length === 0 && <div className="pub-empty">Hali tipografiyaga buyurtma berilmagan.</div>}
			</div>
		</section>

		{creating && <Modal wide kicker="TIPOGRAFIYAGA" title="Zaxira uchun buyurtma" onClose={() => setCreating(false)}>
			<form onSubmit={submit}>
				<LinesEditor state={state} values={values} onChange={setValues} hint={bookId => { const have = stockOf(state, WAREHOUSE, bookId); return { text: `Omborda: ${have} ta`, low: have < 10 } }} />
				<label className="pub-field"><span className="pub-field-label">Izoh <span className="pub-optional">(ixtiyoriy)</span></span><input value={note} onChange={event => setNote(event.target.value)} maxLength={120} /></label>
				<footer className="pub-modal-foot">
					<span className="bf-note">{countCopies(lines)} dona</span>
					<button type="button" className="pub-btn is-ghost" onClick={() => setCreating(false)}>Bekor qilish</button>
					<button type="submit" className="pub-btn" disabled={lines.length === 0}><Send size={15} /> Buyurtma berish</button>
				</footer>
			</form>
		</Modal>}
	</div>
}
