import { useEffect, useState, type FormEvent } from 'react'
import { UserRoundCheck } from 'lucide-react'

import { useBookflow } from '../useBookflow'
import { bookById, formatSum, stockOf } from '../selectors'
import { BookCell, Modal } from '../ui'
import StudentPicker, { type PickedStudent } from './StudentPicker'
import MoneyInput from '../../components/MoneyInput'

/**
 * Filial: kitobni o'quvchiga berish (o'quvchi, nechta dona, olingan pul). `bookId` berilsa kitob tayyor tanlangan bo'ladi,
 * bermasa ro'yxatdan filialda bor kitoblar tanlanadi. "Mavjud kitoblar" va "O'quvchilar" sahifalarida bir xil ishlaydi.
 */
export default function HandOutDialog({ bookId: initialBook, onClose }: { bookId?: string | null; onClose: () => void }) {
	const { state, branchId, actions, report } = useBookflow()
	const available = state.books.filter(book => stockOf(state, branchId, book.id) > 0)
	const [bookId, setBookId] = useState<string>(initialBook ?? '')
	const [quantity, setQuantity] = useState('')
	const [note, setNote] = useState('')
	const [student, setStudent] = useState<PickedStudent>({ id: null, name: '' })
	const [paid, setPaid] = useState('')
	const [paidTouched, setPaidTouched] = useState(false)

	const have = bookId ? stockOf(state, branchId, bookId) : 0
	const price = bookId ? bookById(state, bookId)?.price ?? 0 : 0
	const total = price * (Number(quantity) || 0)
	// Pul maydoni, qo'lda o'zgartirilmaguncha, to'liq narxga teng turadi.
	useEffect(() => { if (!paidTouched) setPaid(total > 0 ? String(total) : '') }, [total, paidTouched])

	async function submit(event: FormEvent) {
		event.preventDefault()
		if (bookId && await report(actions.handOut({ branchId, bookId, quantity: Number(quantity), studentId: student.id, studentName: student.name, paid: Number(paid) || 0, note }), 'Kitob berildi va pul yozib qöyildi.')) onClose()
	}

	return <Modal kicker="FILIALDAN ÇIQIM" title="Kitobni öquvçiga beriş" onClose={onClose}>
		<form onSubmit={submit}>
			{initialBook
				? <BookCell state={state} bookId={initialBook} extra={`Filialda ${have} ta bor · ${formatSum(price)} söm`} />
				: <label className="bf-field"><span className="bf-field-label">Kitob</span>
					<select required autoFocus value={bookId} onChange={event => { setBookId(event.target.value); setQuantity('') }}>
						<option value="">Kitobni tanlang…</option>
						{available.map(book => <option key={book.id} value={book.id}>{book.title} · {stockOf(state, branchId, book.id)} ta · {formatSum(book.price)} söm</option>)}
					</select>
					{available.length === 0 && <small className="bf-combo-note">Filialda berish uçun kitob yöq.</small>}
				</label>}
			<label className="bf-field"><span className="bf-field-label">Öquvçi</span><StudentPicker value={student} onChange={setStudent} /></label>
			<label className="bf-field"><span className="bf-field-label">Neçta dona</span><input required autoFocus={Boolean(initialBook)} type="number" min={1} max={have || undefined} disabled={!bookId} value={quantity} onChange={event => setQuantity(event.target.value)} /></label>
			<label className="bf-field"><span className="bf-field-label">Olingan pul (söm) <span className="bf-optional">jami narx {formatSum(total)}</span></span>
				<MoneyInput decimals min={0} max={total} value={paid} onChange={event => { setPaid(event.target.value); setPaidTouched(true) }} />
			</label>
			{total > 0 && Number(paid) < total && <p className="bf-note">Öquvçining qarzi: {formatSum(total - (Number(paid) || 0))} söm. Keyin “Öquvçilar” bölimidan pul oliş mumkin.</p>}
			<label className="bf-field"><span className="bf-field-label">Izoh <span className="bf-optional">(ixtiyoriy)</span></span><input value={note} onChange={event => setNote(event.target.value)} maxLength={120} placeholder="Masalan, IELTS-12 guruhi" /></label>
			<footer className="bf-modal-foot">
				<button type="button" className="bf-btn is-ghost" onClick={onClose}>Bekor qiliş</button>
				<button type="submit" className="bf-btn" disabled={!bookId}><UserRoundCheck size={14} /> Yozib qöyiş</button>
			</footer>
		</form>
	</Modal>
}
