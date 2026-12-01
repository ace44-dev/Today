import { useMemo, useState, type FormEvent } from 'react'
import { ArrowDownRight, ArrowUpRight, Banknote, CalendarDays, CircleDollarSign, Plus, ReceiptText, X } from 'lucide-react'

import { usePublisherData } from './PublisherDataContext'
import { formatSum, orderTotal } from './orderStatus'

type PaymentDraft = { branch: string; date: string; amount: string; note: string }

function localDateInputValue(date = new Date()) {
	const month = String(date.getMonth() + 1).padStart(2, '0')
	const day = String(date.getDate()).padStart(2, '0')
	return `${date.getFullYear()}-${month}-${day}`
}

export default function AccountsPage() {
	const { orders, payments, addPayment } = usePublisherData()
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

	function submitPayment(event: FormEvent<HTMLFormElement>) {
		event.preventDefault()
		if (!draft || Number(draft.amount) <= 0) { setError('To‘lov summasi noldan katta bo‘lishi kerak.'); return }
		addPayment({ branch: draft.branch, date: draft.date, amount: Number(draft.amount), note: draft.note.trim() || 'Qo‘lda kiritilgan to‘lov' })
		setDraft(null)
	}

	return <div className="pub-accounts-page">
		<header className="pub-page-heading"><div><div className="pub-eyebrow"><span /> FILIALLAR BILAN HISOB-KITOB</div><h1>Hisob <em>daftari.</em></h1><p>Buyurtma qiymati, kelib tushgan to‘lov va qolgan qarz.</p></div><button type="button" className="pub-primary-button" onClick={() => startPayment()}><Plus size={16} /> To‘lov kiritish</button></header>
		<div className="pub-ledger-note"><span><CircleDollarSign size={16} /></span><p><strong>Qo‘lda hisob-kitob</strong> · Avtomatik to‘lov tizimi ulanmagan. Har bir to‘lovni kiritganingizda filial qoldig‘i qayta hisoblanadi.</p><span className="pub-demo-tag"><i /> Namuna</span></div>
		<section className="pub-ledger-summary"><article><span className="pub-kpi-icon"><ReceiptText size={18} /></span><small>JAMI BUYURTMA QIYMATI</small><strong>{formatSum(billedTotal)} <i>so‘m</i></strong><span>{orders.length} ta buyurtma</span></article><article><span className="pub-kpi-icon blue"><Banknote size={18} /></span><small>QABUL QILINGAN TO‘LOV</small><strong>{formatSum(paidTotal)} <i>so‘m</i></strong><span>Barcha filiallar bo‘yicha</span></article><article className="due-card"><span className="pub-kpi-icon rust"><ArrowDownRight size={18} /></span><small>QOLGAN QARZ</small><strong>{formatSum(dueTotal)} <i>so‘m</i></strong><span>{accounts.filter(account => account.due > 0).length} ta filialda to‘lov kutilmoqda</span></article></section>
		<section className="pub-panel pub-ledger-panel"><div className="pub-panel-heading"><div><span className="pub-panel-kicker">FILIAL HISOBI</span><h2>Filiallar kesimida</h2><p>Har bir satrda barcha buyurtmalar va kiritilgan to‘lovlar jamlanadi.</p></div><span className="pub-period-chip">{accounts.length} ta filial</span></div><div className="pub-ledger-table-wrap"><table className="pub-ledger-table"><thead><tr><th>FILIAL</th><th>BUYURTMA</th><th>JAMI HISOB</th><th>TO‘LANGAN</th><th>QOLDIQ</th><th></th></tr></thead><tbody>{accounts.map(account => <tr key={account.branch}><td><span className="pub-branch-avatar">{account.branch.slice(0, 1)}</span><strong>{account.branch}<small>Today filiali</small></strong></td><td>{account.orderCount} ta</td><td>{formatSum(account.billed)} so‘m</td><td>{formatSum(account.paid)} so‘m</td><td><span className={`pub-due-value${account.due === 0 ? ' settled' : ''}`}>{account.due ? `${formatSum(account.due)} so‘m` : account.credit ? `${formatSum(account.credit)} so‘m avans` : 'Yopilgan'}</span></td><td><button type="button" className="pub-table-action" onClick={() => startPayment(account.branch)}>{account.due ? 'To‘lov kiritish' : 'Yozuv qo‘shish'} <ArrowUpRight size={13} /></button></td></tr>)}</tbody><tfoot><tr><td>Jami</td><td>{orders.length} ta</td><td>{formatSum(billedTotal)} so‘m</td><td>{formatSum(paidTotal)} so‘m</td><td>{formatSum(dueTotal)} so‘m</td><td /></tr></tfoot></table></div></section>
		<section className="pub-panel pub-payments-panel"><div className="pub-panel-heading"><div><span className="pub-panel-kicker">TO‘LOV TARIXI</span><h2>Oxirgi yozuvlar</h2><p>Qo‘lda kiritilgan tushumlar</p></div></div><div className="pub-payment-list">{payments.slice(0, 8).map(payment => <article key={payment.id}><span className="pub-payment-icon"><Banknote size={16} /></span><span><strong>{payment.branch} filiali</strong><small><CalendarDays size={12} /> {new Date(`${payment.date}T12:00:00`).toLocaleDateString('uz-UZ', { day: 'numeric', month: 'long', year: 'numeric' })} · {payment.note}</small></span><b>+{formatSum(payment.amount)} <i>so‘m</i></b></article>)}{payments.length === 0 && <div className="pub-empty">Hali to‘lov yozuvi yo‘q.</div>}</div></section>
		{draft && <div className="pub-modal-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setDraft(null) }}><section className="pub-modal" role="dialog" aria-modal="true" aria-labelledby="payment-modal-title"><header><div><span className="pub-panel-kicker">QO‘LDA KIRITISH</span><h2 id="payment-modal-title">Yangi to‘lov</h2></div><button type="button" className="pub-icon-button" onClick={() => setDraft(null)} aria-label="Yopish"><X size={18} /></button></header><form onSubmit={submitPayment}><label>Filial<select required value={draft.branch} onChange={event => setDraft({ ...draft, branch: event.target.value })}>{branches.map(branch => <option key={branch}>{branch}</option>)}</select></label><div className="pub-form-row"><label>Sana<input required type="date" value={draft.date} onChange={event => setDraft({ ...draft, date: event.target.value })} /></label><label>Summa (so‘m)<input required min="1" type="number" value={draft.amount} onChange={event => { setDraft({ ...draft, amount: event.target.value }); setError('') }} placeholder="250000" /></label></div><label>Izoh <span className="pub-optional-label">(ixtiyoriy)</span><textarea value={draft.note} onChange={event => setDraft({ ...draft, note: event.target.value })} maxLength={160} placeholder="Masalan, noyabr hisob-kitobi" /></label>{error && <p className="pub-form-error" role="alert">{error}</p>}<footer><button type="button" className="pub-secondary-button" onClick={() => setDraft(null)}>Bekor qilish</button><button type="submit" className="pub-primary-button"><Plus size={15} /> To‘lovni saqlash</button></footer></form></section></div>}
	</div>
}
