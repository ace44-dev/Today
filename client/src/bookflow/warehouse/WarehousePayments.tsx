import { confirmAction } from '../confirmStore'
import { useState, type FormEvent } from 'react'
import { AlertTriangle, CheckCircle2, CircleDollarSign, HandCoins, Landmark, Layers, ReceiptText, Settings2, Undo2 } from 'lucide-react'

import { useBookflow } from '../useBookflow'
import { branchDebt, branchName, cashInHand, dueLabel, formatSum, handedOverTotal, isoDate, overdueShipments, paymentState, shipmentDue, shipmentTotal } from '../selectors'
import { Kpi, Modal, PageHead } from '../ui'
import { LineTabs, RowMenu, SelectCtl, SortTh } from '../controls'
import { useSort } from '../hooks'
import { fmtDate, summarize } from '../format'
import MoneyInput from '../../components/MoneyInput';

type Tab = 'open' | 'overdue' | 'paid'

export default function WarehousePayments() {
	const { state, now, actions, report } = useBookflow()
	const [tab, setTab] = useState<Tab>('open')
	const [branch, setBranch] = useState('all')
	const [paying, setPaying] = useState(false)
	const [payBranch, setPayBranch] = useState('')
	const [amount, setAmount] = useState('')
	const [paidOn, setPaidOn] = useState(() => isoDate(new Date()))
	const [note, setNote] = useState('')
	const [editingTerm, setEditingTerm] = useState(false)
	const [term, setTerm] = useState(String(state.paymentTermDays))

	const open = state.shipments.filter(item => !item.paidAt)
	const overdue = overdueShipments(state.shipments, now)
	const paid = state.shipments.filter(item => item.paidAt)
	const sum = (list: typeof open) => list.reduce((total, item) => total + shipmentDue(item), 0)
	const debtOf = (id: string) => branchDebt(state.shipments, id)
	const inScope = (list: typeof open) => list.filter(item => branch === 'all' || item.branchId === branch)
	const lists = { open: inScope(open), overdue: inScope(overdue), paid: inScope(paid) }
	const history = state.payments

	function startPayment(forBranch?: string) {
		const target = forBranch ?? state.branches.find(item => debtOf(item.id) > 0)?.id ?? state.branches[0]?.id ?? ''
		setPayBranch(target)
		setAmount(target ? String(debtOf(target)) : '')
		setPaidOn(isoDate(now))
		setNote('')
		setPaying(true)
	}

	function pickBranch(id: string) {
		setPayBranch(id)
		setAmount(String(debtOf(id)))
	}

	async function submit(event: FormEvent) {
		event.preventDefault()
		if (await report(actions.recordPayment(payBranch, Number(amount), paidOn, note), 'To‘lov yozildi, qarz kamaydi.')) setPaying(false)
	}

	async function voidPayment(id: string, label: string) {
		if (await confirmAction({ title: 'To‘lovni bekor qilish', message: `${label} to‘lovini bekor qilasizmi? Qarz qaytadi.`, confirmLabel: 'Bekor qilish', danger: true })) await report(actions.voidPayment(id), 'To‘lov bekor qilindi.')
	}

	async function saveTerm(event: FormEvent) {
		event.preventDefault()
		if (await report(actions.setPaymentTermDays(Number(term)), 'Standart to‘lov muddati yangilandi.')) setEditingTerm(false)
	}

	const { sorted: shown, sort, toggle } = useSort(lists[tab], {
		branch: item => branchName(state, item.branchId),
		number: item => item.number,
		shipped: item => new Date(item.shippedAt).getTime(),
		due: item => item.dueDate,
		total: item => (item.paidAt ? shipmentTotal(item) : shipmentDue(item)),
	}, tab === 'paid' ? { key: 'shipped', dir: 'desc' } : { key: 'due', dir: 'asc' })

	return <div className="bf-view">
		<PageHead icon={ReceiptText} title="Filiallardan to‘lovlar">
			<button type="button" className="bf-btn is-ghost" onClick={() => { setTerm(String(state.paymentTermDays)); setEditingTerm(true) }} title="Kitob yuborilganda filialga beriladigan standart muddat"><Settings2 size={14} /> Muddat: {state.paymentTermDays} kun</button>
			<button type="button" className="bf-btn" onClick={() => startPayment()} disabled={state.branches.length === 0}><HandCoins size={14} /> To‘lov qabul qilish</button>
		</PageHead>

		<section className="bf-kpis is-three" aria-label="To‘lov ko‘rsatkichlari">
			<Kpi hero label="JAMI QARZ" value={formatSum(sum(open))} unit="so‘m" icon={<CircleDollarSign size={14} />} foot={<>{open.length} ta yuborma to‘lanmagan</>} />
			<Kpi danger={overdue.length > 0} label="MUDDATI O‘TGAN" value={formatSum(sum(overdue))} unit="so‘m" icon={<AlertTriangle size={14} />} foot={<>{overdue.length} ta yuborma kechikkan</>} />
			<Kpi label="TOPSHIRILGAN" value={formatSum(handedOverTotal(state.payments, null))} unit="so‘m" icon={<Landmark size={14} />} foot={<>{paid.length} ta yuborma to‘liq yopilgan</>} />
		</section>

		<div className="bf-two is-even">
			<section className="bf-panel">
				<header className="bf-panel-head"><h2>Filiallar bo‘yicha</h2></header>
				<div className="bf-table-wrap">
					<table className="bf-data-table is-flush">
						<thead><tr><th>Filial</th><th className="is-num">Qarz</th><th className="is-num">Filialda pul</th><th className="bf-col-act"><span className="bf-sr">Amallar</span></th></tr></thead>
						<tbody>{state.branches.map(item => {
							const late = overdueShipments(state.shipments, now, item.id)
							const debt = debtOf(item.id)
							return <tr key={item.id}>
								<td><span className="bf-strong">{item.name}</span>{late.length > 0 && <span className="bf-tag is-danger"><AlertTriangle size={10} />{late.length} ta kechikkan</span>}</td>
								<td className="is-num bf-nowrap">{debt > 0 ? <b>{formatSum(debt)}</b> : <span className="bf-faint">0</span>} <small className="bf-faint">so‘m</small></td>
								<td className="is-num bf-nowrap" title="Filial o‘quvchilardan yig‘gan, lekin hali topshirmagan pul">{formatSum(cashInHand(state.sales, state.payments, item.id))} <small className="bf-faint">so‘m</small></td>
								<td className="bf-col-act">{debt > 0 && <button type="button" className="bf-btn is-ghost is-quiet" onClick={() => startPayment(item.id)}><HandCoins size={12} /> To‘lov</button>}</td>
							</tr>
						})}</tbody>
					</table>
				</div>
			</section>
			<section className="bf-panel">
				<header className="bf-panel-head"><h2>Qabul qilingan to‘lovlar</h2><span className="bf-faint">{history.length} ta</span></header>
				<div className="bf-table-wrap bf-scroll">
					<table className="bf-data-table is-flush is-fixed">
						<colgroup><col style={{ width: '26%' }} /><col style={{ width: '38%' }} /><col style={{ width: '28%' }} /><col style={{ width: '8%' }} /></colgroup>
						<thead><tr><th>Sana</th><th>Filial</th><th className="is-num">Summa</th><th className="bf-col-act"><span className="bf-sr">Amallar</span></th></tr></thead>
						<tbody>{history.map(item => <tr key={item.id}>
							<td className="bf-nowrap">{fmtDate(item.paidOn)}</td>
							<td className="bf-cell-books" title={item.note || undefined}><span className="bf-strong">{branchName(state, item.branchId)}</span>{item.note && <small className="bf-sub">{item.note}</small>}</td>
							<td className="is-num bf-nowrap"><b>{formatSum(item.amount)}</b> <small className="bf-faint">so‘m</small></td>
							<td className="bf-col-act"><RowMenu items={[{ label: 'To‘lovni bekor qilish', icon: Undo2, danger: true, onClick: () => voidPayment(item.id, `${branchName(state, item.branchId)} · ${fmtDate(item.paidOn)} · ${formatSum(item.amount)} so‘m`) }]} /></td>
						</tr>)}</tbody>
					</table>
					{history.length === 0 && <div className="bf-empty">Hali to‘lov yozilmagan.</div>}
				</div>
			</section>
		</div>

		<LineTabs value={tab} onChange={setTab} tabs={[
			{ key: 'open', label: 'To‘lanmagan', icon: Layers, count: lists.open.length },
			{ key: 'overdue', label: 'Muddati o‘tgan', icon: AlertTriangle, count: lists.overdue.length },
			{ key: 'paid', label: 'To‘langan', icon: CheckCircle2, count: lists.paid.length },
		]} />

		<div className="bf-toolbar">
			<SelectCtl label="Filial bo‘yicha filtr" value={branch} onChange={setBranch} options={[{ value: 'all', label: 'Barcha filiallar' }, ...state.branches.map(item => ({ value: item.id, label: item.name }))]} />
		</div>

		<div className="bf-table-wrap">
			<table className="bf-data-table">
				<thead><tr>
					<SortTh id="branch" label="Filial" sort={sort} onSort={toggle} />
					<SortTh id="number" label="Yuborma" sort={sort} onSort={toggle} />
					<th>Kitoblar</th>
					<SortTh id="shipped" label="Yuborilgan" sort={sort} onSort={toggle} />
					<SortTh id="due" label={tab === 'paid' ? 'To‘langan' : 'Muddat'} sort={sort} onSort={toggle} />
					<SortTh id="total" label={tab === 'paid' ? 'Summa' : 'Qoldiq'} sort={sort} onSort={toggle} className="is-num" />
				</tr></thead>
				<tbody>{shown.map(item => {
					const status = paymentState(item, now)
					const partial = !item.paidAt && item.paidAmount > 0
					return <tr key={item.id}>
						<td><span className="bf-strong">{branchName(state, item.branchId)}</span></td>
						<td><span className="bf-id">{item.number}</span></td>
						<td className="bf-cell-books" title={summarize(state, item.lines, 10)}>{summarize(state, item.lines, 1)}</td>
						<td className="bf-nowrap">{fmtDate(item.shippedAt)}{!item.receivedAt && <span className="bf-tag is-warn" title="Filial hali qabul qilmagan">Yo‘lda</span>}</td>
						<td className="bf-nowrap"><span className={`bf-due is-${status}`}>{item.paidAt ? fmtDate(item.paidAt) : `${fmtDate(item.dueDate)} · ${dueLabel(item, now)}`}</span></td>
						<td className="is-num bf-nowrap"><b>{formatSum(item.paidAt ? shipmentTotal(item) : shipmentDue(item))}</b> <small className="bf-faint">so‘m</small>{partial && <small className="bf-sub">{formatSum(shipmentTotal(item))} dan {formatSum(item.paidAmount)} to‘langan</small>}</td>
					</tr>
				})}</tbody>
			</table>
			{shown.length === 0 && <div className="bf-empty">Bu bo‘limda yuborma yo‘q.</div>}
		</div>

		{paying && <Modal kicker="FILIALDAN PUL" title="To‘lov qabul qilish" onClose={() => setPaying(false)}>
			<form onSubmit={submit}>
				<label className="bf-field"><span className="bf-field-label">Filial</span>
					<select required value={payBranch} onChange={event => pickBranch(event.target.value)}>
						{state.branches.map(item => <option key={item.id} value={item.id}>{item.name} · qarz {formatSum(debtOf(item.id))} so‘m</option>)}
					</select>
				</label>
				<label className="bf-field"><span className="bf-field-label">Topshirilgan pul (so‘m) <span className="bf-optional">qarz {formatSum(debtOf(payBranch))}</span></span>
					<MoneyInput decimals required autoFocus min={1} max={debtOf(payBranch)} value={amount} onChange={event => setAmount(event.target.value)} />
				</label>
				<label className="bf-field"><span className="bf-field-label">Sana</span><input required type="date" max={isoDate(now)} value={paidOn} onChange={event => setPaidOn(event.target.value)} /></label>
				<label className="bf-field"><span className="bf-field-label">Izoh <span className="bf-optional">(ixtiyoriy)</span></span><input value={note} onChange={event => setNote(event.target.value)} maxLength={300} placeholder="Masalan, naqd, kassaga topshirildi" /></label>
				<footer className="bf-modal-foot">
					<button type="button" className="bf-btn is-ghost" onClick={() => setPaying(false)}>Bekor qilish</button>
					<button type="submit" className="bf-btn" disabled={debtOf(payBranch) <= 0}><HandCoins size={14} /> Yozish</button>
				</footer>
			</form>
		</Modal>}

		{editingTerm && <Modal kicker="SOZLAMA" title="Standart to‘lov muddati" onClose={() => setEditingTerm(false)}>
			<form onSubmit={saveTerm}>
				<p className="bf-note">Kitob yuborilganda filialga beriladigan muddat. Har bir yuborishda uni o‘zgartirish mumkin.</p>
				<label className="bf-field"><span className="bf-field-label">Muddat (kun)</span><input required autoFocus type="number" min={1} max={120} value={term} onChange={event => setTerm(event.target.value)} /></label>
				<footer className="bf-modal-foot">
					<button type="button" className="bf-btn is-ghost" onClick={() => setEditingTerm(false)}>Bekor qilish</button>
					<button type="submit" className="bf-btn" disabled={Number(term) === state.paymentTermDays}>Saqlash</button>
				</footer>
			</form>
		</Modal>}
	</div>
}
