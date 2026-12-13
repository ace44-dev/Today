import { useState, type FormEvent } from 'react'
import { PackageCheck, TriangleAlert } from 'lucide-react'

import type { Line } from './types'
import { Modal, BookCell } from './ui'
import { useBookflow } from './useBookflow'

/**
 * Qabul: har kitobni sanab, haqiqatda kelgan sonni yozadi. Hammasi to'liq kelsa — bitta bosish,
 * kam kelsa — kamomad ko'rinadi va sabab yozilishi shart.
 */
export default function ReceiveModal({ kind, source, onClose }: { kind: 'shipment' | 'print'; source: { id: string; number: string; lines: Line[] }; onClose: () => void }) {
	const { state, actions, report } = useBookflow()
	const [values, setValues] = useState<Record<string, string>>({})
	const [note, setNote] = useState('')
	const [busy, setBusy] = useState(false)

	const got = (line: Line) => (values[line.bookId] === undefined || values[line.bookId] === '' ? line.quantity : Number(values[line.bookId]))
	const invalid = source.lines.some(line => !Number.isInteger(got(line)) || got(line) < 0 || got(line) > line.quantity)
	const shortage = invalid ? 0 : source.lines.reduce((sum, line) => sum + (line.quantity - got(line)), 0)
	const needsNote = shortage > 0 && note.trim().length < 3

	async function submit(event: FormEvent) {
		event.preventDefault()
		if (invalid || needsNote || busy) return
		setBusy(true)
		const counted = { lines: source.lines.map(line => ({ bookId: line.bookId, quantity: got(line) })), note: note.trim() }
		const pending = kind === 'shipment' ? actions.receiveShipment(source.id, counted) : actions.receivePrintOrder(source.id, counted)
		const ok = await report(pending, shortage > 0 ? `${source.number} qabul qilindi, kamomad ${shortage} dona yozildi.` : kind === 'shipment' ? `${source.number} qabul qilindi.` : `${source.number} omborga qabul qilindi.`)
		setBusy(false)
		if (ok) onClose()
	}

	return <Modal kicker={kind === 'shipment' ? 'YUBORMA QABULI' : 'TIPOGRAFIYA QABULI'} title={`${source.number} · sanab qabul qiling`} onClose={onClose}>
		<form onSubmit={submit}>
			<table className="bf-data-table is-dense">
				<thead><tr><th>Kitob</th><th className="is-num">Yuborildi</th><th className="is-num">Keldi</th></tr></thead>
				<tbody>{source.lines.map(line => <tr key={line.bookId}>
					<td><BookCell state={state} bookId={line.bookId} /></td>
					<td className="is-num">{line.quantity}</td>
					<td className="is-num"><input className="bf-cell-input" type="number" inputMode="numeric" min={0} max={line.quantity} step={1} value={values[line.bookId] ?? String(line.quantity)} aria-label="Haqiqatda kelgan son" onChange={event => setValues({ ...values, [line.bookId]: event.target.value })} /></td>
				</tr>)}</tbody>
			</table>
			{shortage > 0 && <>
				<div className="bf-alert" role="alert"><TriangleAlert size={15} /><span>Kamomad: <b>{shortage} dona</b>. {kind === 'shipment' ? 'Kam kelgan qism filial qarziga hisoblanmaydi, ombor uni qaytadan yuborishi mumkin.' : 'Kam kelgan qism omborga qo‘shilmaydi, tipografiya bilan hal qiling.'}</span></div>
				<label className="bf-field"><span className="bf-field-label">Sababi</span><input value={note} onChange={event => setNote(event.target.value)} maxLength={300} placeholder="Masalan: quti yirtilgan, 2 ta kitob yo‘q" autoFocus /></label>
			</>}
			<footer className="bf-modal-foot">
				<span className="bf-note">{shortage > 0 ? 'Kam keldi' : 'Hammasi to‘liq keldi'}</span>
				<button type="button" className="bf-btn is-ghost" onClick={onClose}>Bekor qilish</button>
				<button type="submit" className="bf-btn" disabled={invalid || needsNote || busy}><PackageCheck size={14} /> Qabul qilish</button>
			</footer>
		</form>
	</Modal>
}
