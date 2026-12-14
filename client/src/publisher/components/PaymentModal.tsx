import { useMemo, useState, type FormEvent } from 'react'
import { Check, Info } from 'lucide-react'

import { Modal } from '../../bookflow/ui'
import { orderDue } from '../accounting'
import { formatSum, orderTotal } from '../orderStatus'
import { usePublisherData, type PublisherPayment } from '../PublisherDataContext'
import MoneyInput from '../../components/MoneyInput';

export interface PaymentTarget {
	branch?: string
	orderId?: number
	/** Berilsa — shu to'lov tahrirlanadi. */
	payment?: PublisherPayment
}

const today = () => {
	const date = new Date()
	return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

const idOf = (order: { id?: number; number: string }) => order.id ?? Number(order.number.match(/(\d+)$/)?.[1])

/** To'lov kiritish yoki tahrirlash: avtomatik (eng eski qarzga) yoki aniq buyurtmaga. */
export default function PaymentModal({ target, branches, onClose }: { target: PaymentTarget; branches: string[]; onClose: () => void }) {
	const { orders, addPayment, updatePayment } = usePublisherData()
	const editing = target.payment
	const [branch, setBranch] = useState(editing?.branch ?? target.branch ?? branches[0] ?? '')
	const [orderId, setOrderId] = useState(String(editing?.orderId ?? target.orderId ?? ''))
	const [amount, setAmount] = useState(editing ? String(editing.amount) : '')
	const [date, setDate] = useState(editing?.date ?? today())
	const [note, setNote] = useState(editing && editing.note !== 'Qo‘lda kiritilgan to‘lov' ? editing.note : '')
	const [error, setError] = useState('')
	const [saving, setSaving] = useState(false)

	const open = useMemo(() => orders
		.filter(order => order.branch === branch && (orderDue(order) > 0 || String(idOf(order)) === orderId))
		.sort((a, b) => a.createdAt.localeCompare(b.createdAt)), [orders, branch, orderId])
	const branchDebt = open.reduce((sum, order) => sum + orderDue(order), 0)
	const chosen = open.find(order => String(idOf(order)) === orderId)
	const value = Number(amount) || 0
	const target$ = chosen ? orderDue(chosen) : branchDebt
	const extra = Math.max(value - target$, 0)

	async function submit(event: FormEvent) {
		event.preventDefault()
		if (value <= 0) { setError('To‘lov summasi noldan katta bo‘lishi kerak.'); return }
		setSaving(true)
		const common = { date, amount: value, note: note.trim() || 'Qo‘lda kiritilgan to‘lov', orderId: orderId ? Number(orderId) : undefined }
		const saved = editing ? await updatePayment(editing.id, common) : await addPayment({ branch, ...common })
		setSaving(false)
		if (saved) onClose()
		else setError('To‘lovni saqlab bo‘lmadi. Yuqoridagi xabarni tekshiring.')
	}

	return <Modal kicker={editing ? 'TO‘LOVNI TAHRIRLASH' : 'QO‘LDA KIRITISH'} title={editing ? `To‘lov #${editing.id}` : 'Yangi to‘lov'} onClose={onClose}>
		<form onSubmit={submit}>
			<label className="bf-field"><span className="bf-field-label">Filial</span>
				<select required value={branch} disabled={Boolean(editing) || Boolean(target.orderId)} onChange={event => { setBranch(event.target.value); setOrderId('') }}>{branches.map(item => <option key={item}>{item}</option>)}</select>
			</label>
			<label className="bf-field"><span className="bf-field-label">Qaysi buyurtma uchun</span>
				<select value={orderId} onChange={event => setOrderId(event.target.value)}>
					<option value="">Avtomatik: eng eski qarzdan boshlab ({formatSum(branchDebt)} so‘m)</option>
					{open.map(order => <option key={order.number} value={String(idOf(order))}>{order.number} · {order.studentName} · qoldiq {formatSum(orderDue(order))}</option>)}
				</select>
			</label>
			<div className="pp-field-row">
				<label className="bf-field"><span className="bf-field-label">Summa (so‘m)</span><MoneyInput required min="1" value={amount} onChange={event => { setAmount(event.target.value); setError('') }} placeholder="250000" /></label>
				<label className="bf-field"><span className="bf-field-label">Sana</span><input required type="date" value={date} onChange={event => setDate(event.target.value)} /></label>
			</div>
			<div className="pp-quick">
				{target$ > 0 && <button type="button" className="bf-btn is-ghost is-quiet" onClick={() => setAmount(String(target$))}>To‘liq qoldiq: {formatSum(target$)}</button>}
				{chosen && <span className="bf-note">Buyurtma summasi {formatSum(orderTotal(chosen))}, to‘langan {formatSum(chosen.paid ?? 0)}</span>}
			</div>
			{value > 0 && <p className={`pp-hint-line${extra > 0 ? ' is-warn' : ''}`}><Info size={13} />
				{extra > 0
					? chosen ? <>Buyurtma qoldig‘i {formatSum(target$)} so‘m. Ortiqcha {formatSum(extra)} so‘m filialning boshqa qarzlariga o‘tadi, qolsa avans bo‘ladi.</> : <>Filial qarzi {formatSum(target$)} so‘m. Ortiqcha {formatSum(extra)} so‘m avans bo‘lib turadi.</>
					: <>To‘lovdan keyin {chosen ? 'buyurtma' : 'filial'} qoldig‘i: {formatSum(target$ - value)} so‘m.</>}
			</p>}
			<label className="bf-field"><span className="bf-field-label">Izoh <span className="bf-optional">(ixtiyoriy)</span></span><textarea value={note} onChange={event => setNote(event.target.value)} maxLength={160} placeholder="Masalan, naqd pul / noyabr hisob-kitobi" /></label>
			{error && <p className="pp-error" role="alert">{error}</p>}
			<footer className="bf-modal-foot">
				<button type="button" className="bf-btn is-ghost" onClick={onClose}>Bekor qilish</button>
				<button type="submit" className="bf-btn" disabled={saving}><Check size={14} /> {editing ? 'Saqlash' : 'To‘lovni saqlash'}</button>
			</footer>
		</form>
	</Modal>
}
