import { useMemo, useState, type FormEvent } from 'react'
import { ArrowDownRight, ArrowUpRight, Banknote, CalendarDays, CircleDollarSign, Plus, ReceiptText, X } from 'lucide-react'

import { usePublisherData } from './PublisherDataContext'
import { formatCalendarDate, formatSum, orderTotal } from './orderStatus'

type PaymentDraft = { branch: string; date: string; amount: string; note: string }

function localDateInputValue(date = new Date()) {
	const month = String(date.getMonth() + 1).padStart(2, '0')
	const day = String(date.getDate()).padStart(2, '0')
	return `${date.getFullYear()}-${month}-${day}`
}

export default function AccountsPage() {
	const { orders, payments, addPayment, demo } = usePublisherData()
	const branches = useMemo(() => [...new Set([...orders.map(order => order.branch), ...payments.map(payment => payment.branch)])].sort(), [orders, payments])
	const accounts = branches.map(branch => {
		const billed = orders.filter(order => order.branch === branch).reduce((sum, order) => sum + orderTotal(order), 0)
		const paid = payments.filter(payment => payment.branch === branch).reduce((sum, payment) => sum + payment.amount, 0)
		return { branch, billed, paid, due: Math.max(billed - paid, 0), credit: Math.max(paid - billed, 0), orderCount: orders.filter(order => order.branch === branch).length }
	}).sort((a, b) => b.due - a.due)
	const billedTotal = accounts.reduce((sum, item) => sum + item.billed, 0)
	const paidTotal = accounts.reduce((sum, item) => sum + item.paid, 0)
	const dueTotal = accounts.reduce((sum, item) => sum + item.due, 0)
	const [draft, setDraft] = useState<PaymentDraft | null>(null)
	const [error, setError] = useState('')

	function startPayment(branch = branches[0] ?? '') {
		setError('')
		setDraft({ branch, date: localDateInputValue(), amount: '', note: '' })
	}

	async function submitPayment(event: FormEvent<HTMLFormElement>) {
		event.preventDefault()
		if (!draft || Number(draft.amount) <= 0) { setError('To‘lov summasi noldan katta bo‘lishi kerak.'); return }
		const saved = await addPayment({ branch: draft.branch, date: draft.date, amount: Number(draft.amount), note: draft.note.trim() || 'Qo‘lda kiritilgan to‘lov' })
		if (saved) setDraft(null)
		else setError('To‘lovni saqlab bo‘lmadi. Yuqoridagi xabarni tekshiring.')
	}

	return <div className="pub-view">
		<header className="pub-masthead is-compact">
			<div className="pub-masthead-actions">
				<button type="button" className="pub-btn" onClick={() => startPayment()}><Plus size={15} /> To‘lov kiritish</button>
			</div>
		</header>

		<div className="pub-notice">
			<CircleDollarSign size={16} />
			<p><strong>Qo‘lda hisob-kitob</strong> · Avtomatik to‘lov tizimi ulanmagan. Har bir to‘lovni kiritganingizda filial qoldig‘i qayta hisoblanadi.</p>
			{demo && <span className="pub-demo"><i /> Namuna</span>}
		</div>

		<section className="pub-ledger-stats" aria-label="Hisob-kitob ko‘rsatkichlari">
			<article className="pub-ledger-stat"><i><ReceiptText size={15} /></i><small>JAMI BUYURTMA QIYMATI</small><strong>{formatSum(billedTotal)} <i>so‘m</i></strong><span>{orders.length} ta buyurtma</span></article>
			<article className="pub-ledger-stat"><i><Banknote size={15} /></i><small>QABUL QILINGAN TO‘LOV</small><strong>{formatSum(paidTotal)} <i>so‘m</i></strong><span>Barcha filiallar bo‘yicha</span></article>
			<article className="pub-ledger-stat is-due"><i><ArrowDownRight size={15} /></i><small>QOLGAN QARZ</small><strong>{formatSum(dueTotal)} <i>so‘m</i></strong><span>{accounts.filter(account => account.due > 0).length} ta filialda to‘lov kutilmoqda</span></article>
		</section>

		<section className="pub-card">
			<header className="pub-card-head">
				<div><span className="pub-card-kicker">FILIAL HISOBI</span><h2 className="pub-card-title">Filiallar kesimida</h2><p className="pub-card-sub">Har bir satrda barcha buyurtmalar va kiritilgan to‘lovlar jamlanadi.</p></div>
				<span className="pub-chip">{accounts.length} TA FILIAL</span>
			</header>
			<div className="pub-table-wrap pub-ledger-desktop">
				<table className="pub-ledger-table">
					<thead><tr><th>FILIAL</th><th>BUYURTMA</th><th>JAMI HISOB</th><th>TO‘LANGAN</th><th>QOLDIQ</th><th></th></tr></thead>
					<tbody>{accounts.map(account => <tr key={account.branch}>
						<td><span className="pub-branch"><i>{account.branch.slice(0, 1)}</i><strong>{account.branch}<small>Today filiali</small></strong></span></td>
						<td>{account.orderCount} ta</td>
						<td>{formatSum(account.billed)} so‘m</td>
						<td>{formatSum(account.paid)} so‘m</td>
						<td><span className={`pub-due${account.due === 0 ? ' is-settled' : ''}`}>{account.due ? `${formatSum(account.due)} so‘m` : account.credit ? `${formatSum(account.credit)} so‘m avans` : 'Yopilgan'}</span></td>
						<td><button type="button" className="pub-table-action" onClick={() => startPayment(account.branch)}>{account.due ? 'To‘lov kiritish' : 'Yozuv qo‘shish'} <ArrowUpRight size={13} /></button></td>
					</tr>)}</tbody>
					<tfoot><tr><td>Jami</td><td>{orders.length} ta</td><td>{formatSum(billedTotal)} so‘m</td><td>{formatSum(paidTotal)} so‘m</td><td>{formatSum(dueTotal)} so‘m</td><td /></tr></tfoot>
				</table>
			</div>
			<div className="pub-ledger-cards">
				{accounts.map(account => <article className="pub-ledger-card" key={account.branch}>
					<header>
						<span className="pub-branch"><i>{account.branch.slice(0, 1)}</i><strong>{account.branch}<small>Today filiali</small></strong></span>
						<span className="pub-ledger-due"><small>Qoldiq</small><b className={`pub-due${account.due === 0 ? ' is-settled' : ''}`}>{account.due ? `${formatSum(account.due)} so‘m` : account.credit ? `${formatSum(account.credit)} so‘m avans` : 'Yopilgan'}</b></span>
					</header>
					<dl>
						<div><dt>Buyurtma</dt><dd>{account.orderCount} ta</dd></div>
						<div><dt>Jami hisob</dt><dd>{formatSum(account.billed)} so‘m</dd></div>
						<div><dt>To‘langan</dt><dd>{formatSum(account.paid)} so‘m</dd></div>
					</dl>
					<button type="button" className="pub-table-action" onClick={() => startPayment(account.branch)}>{account.due ? 'To‘lov kiritish' : 'Yozuv qo‘shish'} <ArrowUpRight size={13} /></button>
				</article>)}
			</div>
		</section>

		<section className="pub-card">
			<header className="pub-card-head">
				<div><span className="pub-card-kicker">TO‘LOV TARIXI</span><h2 className="pub-card-title">Oxirgi yozuvlar</h2><p className="pub-card-sub">Qo‘lda kiritilgan tushumlar</p></div>
			</header>
			<div className="pub-payments">
				{payments.slice(0, 8).map(payment => <article className="pub-payment" key={payment.id}>
					<i><Banknote size={15} /></i>
					<span className="pub-payment-copy"><strong>{payment.branch} filiali</strong><small><CalendarDays size={12} /> {formatCalendarDate(new Date(`${payment.date}T12:00:00`))} · {payment.note}</small></span>
					<b>+{formatSum(payment.amount)} <small>so‘m</small></b>
				</article>)}
				{payments.length === 0 && <div className="pub-empty">Hali to‘lov yozuvi yo‘q.</div>}
			</div>
		</section>

		{draft && <div className="pub-modal-layer" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setDraft(null) }}>
			<section className="pub-modal" role="dialog" aria-modal="true" aria-labelledby="payment-modal-title">
				<header className="pub-modal-head">
					<div><span className="pub-card-kicker">QO‘LDA KIRITISH</span><h2 id="payment-modal-title" className="pub-modal-title">Yangi to‘lov</h2></div>
					<button type="button" className="pub-icon-btn" onClick={() => setDraft(null)} aria-label="Yopish"><X size={16} /></button>
				</header>
				<form onSubmit={submitPayment}>
					<label className="pub-field"><span className="pub-field-label">Filial</span><select required value={draft.branch} onChange={event => setDraft({ ...draft, branch: event.target.value })}>{branches.map(branch => <option key={branch}>{branch}</option>)}</select></label>
					<div className="pub-field-row">
						<label className="pub-field"><span className="pub-field-label">Sana</span><input required type="date" value={draft.date} onChange={event => setDraft({ ...draft, date: event.target.value })} /></label>
						<label className="pub-field"><span className="pub-field-label">Summa (so‘m)</span><input required min="1" type="number" value={draft.amount} onChange={event => { setDraft({ ...draft, amount: event.target.value }); setError('') }} placeholder="250000" /></label>
					</div>
					<label className="pub-field"><span className="pub-field-label">Izoh <span className="pub-optional">(ixtiyoriy)</span></span><textarea value={draft.note} onChange={event => setDraft({ ...draft, note: event.target.value })} maxLength={160} placeholder="Masalan, noyabr hisob-kitobi" /></label>
					{error && <p className="pub-form-error" role="alert">{error}</p>}
					<footer className="pub-modal-foot">
						<button type="button" className="pub-btn is-ghost" onClick={() => setDraft(null)}>Bekor qilish</button>
						<button type="submit" className="pub-btn"><Plus size={15} /> To‘lovni saqlash</button>
					</footer>
				</form>
			</section>
		</div>}
	</div>
}
