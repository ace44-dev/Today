import { confirmAction } from '../confirmStore'
import { useState, type FormEvent } from 'react'
import { AlertTriangle, Check, CheckCircle2, CircleDollarSign, Hourglass, Landmark, Layers, ReceiptText, Settings2, Undo2, X } from 'lucide-react'

import { useBookflow } from '../useBookflow'
import { branchDebt, branchName, cashInHand, dueLabel, formatSum, handedOverTotal, overdueShipments, paymentState, shipmentDue, shipmentTotal } from '../selectors'
import { Kpi, Modal, PageHead } from '../ui'
import { LineTabs, RowMenu, SelectCtl, SortTh } from '../controls'
import { useSort } from '../hooks'
import { fmtDate, summarize } from '../format'
import { getUserRole } from '../../services/auth'
import { decideBookPayment, receiverLabel, useIncomingBookPayments } from '../incoming'
import { refreshBookflow } from '../store'
import type { Payment } from '../types'

type Tab = 'open' | 'overdue' | 'paid'

export default function WarehousePayments() {
	const { state, now, actions, report } = useBookflow()
	const [tab, setTab] = useState<Tab>('open')
	const [branch, setBranch] = useState('all')
	const [rejecting, setRejecting] = useState<Payment | null>(null)
	const [reason, setReason] = useState('')
	const incoming = useIncomingBookPayments()
	const isAdmin = getUserRole() === 'superadmin'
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
	const waiting = (incoming.items ?? []).filter(item => item.status === 'pending')
	const waitingOf = (id: string) => (state.paymentRequests ?? []).filter(item => item.status === 'pending' && item.branchId === id).reduce((total, item) => total + item.amount, 0)

	async function decide(item: Payment, accept: boolean, note = '') {
		const failed = await decideBookPayment(item.id, accept, note)
		if (await report(Promise.resolve(failed ? { ok: false as const, error: failed } : { ok: true as const }), accept ? 'Oldim: qarz kamaydi.' : 'Filialga «olmadim» deb yuborildi.')) {
			setRejecting(null)
			setReason('')
			await Promise.all([incoming.reload(), refreshBookflow()])
		}
	}

	async function voidPayment(id: string, label: string) {
		if (await confirmAction({ title: 'Tölovni bekor qiliş', message: `${label} tölovini bekor qilasizmi? Qarz qaytadi.`, confirmLabel: 'Bekor qiliş', danger: true })) await report(actions.voidPayment(id), 'Tölov bekor qilindi.')
	}

	async function saveTerm(event: FormEvent) {
		event.preventDefault()
		if (await report(actions.setPaymentTermDays(Number(term)), 'Standart tölov muddati yangilandi.')) setEditingTerm(false)
	}

	const { sorted: shown, sort, toggle } = useSort(lists[tab], {
		branch: item => branchName(state, item.branchId),
		number: item => item.number,
		shipped: item => new Date(item.shippedAt).getTime(),
		due: item => item.dueDate,
		total: item => (item.paidAt ? shipmentTotal(item) : shipmentDue(item)),
	}, tab === 'paid' ? { key: 'shipped', dir: 'desc' } : { key: 'due', dir: 'asc' })

	return <div className="bf-view">
		<PageHead icon={ReceiptText} title="Filiallardan tölovlar">
			<button type="button" className="bf-btn is-ghost" onClick={() => { setTerm(String(state.paymentTermDays)); setEditingTerm(true) }} title="Kitob yuborilganda filialga beriladigan standart muddat"><Settings2 size={14} /> Muddat: {state.paymentTermDays} kun</button>
		</PageHead>

		<section className="bf-kpis is-three" aria-label="Tölov körsatkiçlari">
			<Kpi hero label="JAMI QARZ" value={formatSum(sum(open))} unit="söm" icon={<CircleDollarSign size={14} />} foot={<>{open.length} ta jönatma tölanmagan</>} />
			<Kpi danger={overdue.length > 0} label="MUDDATI ÖTGAN" value={formatSum(sum(overdue))} unit="söm" icon={<AlertTriangle size={14} />} foot={<>{overdue.length} ta jönatma keçikkan</>} />
			<Kpi label="TOPSHIRILGAN" value={formatSum(handedOverTotal(state.payments, null))} unit="söm" icon={<Landmark size={14} />} foot={<>{paid.length} ta jönatma töliq yopilgan</>} />
		</section>

		<section className="bf-panel">
			<header className="bf-panel-head"><h2>Filial «berdim» degan pullar</h2><span className="bf-faint">Pulni olgan bölsangiz «Oldim» ni bosing: qarz şunda kamayadi</span></header>
			<div className="bf-table-wrap">
				<table className="bf-data-table is-flush">
					<thead><tr><th>Filial</th><th>Kim berdi</th><th>Sana</th><th className="is-num">Summa</th><th className="bf-col-act"><span className="bf-sr">Amallar</span></th></tr></thead>
					<tbody>{waiting.map(item => <tr key={item.id}>
						<td><span className="bf-strong">{branchName(state, item.branchId)}</span>{item.note && <small className="bf-sub">{item.note}</small>}</td>
						<td>{item.by ?? '—'}</td>
						<td className="bf-nowrap">{fmtDate(item.paidOn)}</td>
						<td className="is-num bf-nowrap"><b>{formatSum(item.amount)}</b> <small className="bf-faint">söm</small></td>
						<td className="bf-nowrap" style={{ textAlign: 'right' }}>
							<button type="button" className="bf-btn is-ghost is-quiet" onClick={() => { setRejecting(item); setReason('') }}><X size={12} /> Olmadim</button>{' '}
							<button type="button" className="bf-btn" onClick={() => decide(item, true)}><Check size={14} /> Oldim</button>
						</td>
					</tr>)}</tbody>
				</table>
				{incoming.items !== null && waiting.length === 0 && <div className="bf-empty">Tasdiq kutayotgan pul yöq.</div>}
				{incoming.error && <div className="bf-empty">{incoming.error}</div>}
			</div>
		</section>

		<div className="bf-two is-even">
			<section className="bf-panel">
				<header className="bf-panel-head"><h2>Filiallar böyiça</h2></header>
				<div className="bf-table-wrap">
					<table className="bf-data-table is-flush">
						<thead><tr><th>Filial</th><th className="is-num">Qarz</th><th className="is-num">Filialda pul</th><th className="is-num">Tasdiq kutmoqda</th></tr></thead>
						<tbody>{state.branches.map(item => {
							const late = overdueShipments(state.shipments, now, item.id)
							const debt = debtOf(item.id)
							return <tr key={item.id}>
								<td><span className="bf-strong">{item.name}</span>{late.length > 0 && <span className="bf-tag is-danger"><AlertTriangle size={10} />{late.length} ta keçikkan</span>}</td>
								<td className="is-num bf-nowrap">{debt > 0 ? <b>{formatSum(debt)}</b> : <span className="bf-faint">0</span>} <small className="bf-faint">söm</small></td>
								<td className="is-num bf-nowrap" title="Filial öquvçilardan yiğgan, lekin hali topşirmagan pul">{formatSum(cashInHand(state.sales, state.payments, item.id))} <small className="bf-faint">söm</small></td>
								<td className="is-num bf-nowrap">{waitingOf(item.id) > 0 ? <span className="bf-tag is-warn"><Hourglass size={10} />{formatSum(waitingOf(item.id))}</span> : <span className="bf-faint">—</span>}</td>
							</tr>
						})}</tbody>
					</table>
				</div>
			</section>
			<section className="bf-panel">
				<header className="bf-panel-head"><h2>Olingan pullar</h2><span className="bf-faint">{history.length} ta</span></header>
				<div className="bf-table-wrap bf-scroll">
					<table className="bf-data-table is-flush is-fixed">
						<colgroup><col style={{ width: '26%' }} /><col style={{ width: '38%' }} /><col style={{ width: '28%' }} /><col style={{ width: '8%' }} /></colgroup>
						<thead><tr><th>Sana</th><th>Filial → kim oldi</th><th className="is-num">Summa</th><th className="bf-col-act"><span className="bf-sr">Amallar</span></th></tr></thead>
						<tbody>{history.map(item => <tr key={item.id}>
							<td className="bf-nowrap">{fmtDate(item.paidOn)}</td>
							<td className="bf-cell-books" title={item.note || undefined}><span className="bf-strong">{branchName(state, item.branchId)}</span><small className="bf-sub">→ {receiverLabel(item)}{item.note ? ` · ${item.note}` : ''}</small></td>
							<td className="is-num bf-nowrap"><b>{formatSum(item.amount)}</b> <small className="bf-faint">söm</small></td>
							<td className="bf-col-act">{isAdmin && <RowMenu items={[{ label: 'Tölovni bekor qiliş', icon: Undo2, danger: true, onClick: () => voidPayment(item.id, `${branchName(state, item.branchId)} · ${fmtDate(item.paidOn)} · ${formatSum(item.amount)} söm`) }]} />}</td>
						</tr>)}</tbody>
					</table>
					{history.length === 0 && <div className="bf-empty">Hali pul olinmagan.</div>}
				</div>
			</section>
		</div>

		<LineTabs value={tab} onChange={setTab} tabs={[
			{ key: 'open', label: 'Tölanmagan', icon: Layers, count: lists.open.length },
			{ key: 'overdue', label: 'Muddati ötgan', icon: AlertTriangle, count: lists.overdue.length },
			{ key: 'paid', label: 'Tölangan', icon: CheckCircle2, count: lists.paid.length },
		]} />

		<div className="bf-toolbar">
			<SelectCtl label="Filial böyiça filtr" value={branch} onChange={setBranch} options={[{ value: 'all', label: 'Barça filiallar' }, ...state.branches.map(item => ({ value: item.id, label: item.name }))]} />
		</div>

		<div className="bf-table-wrap">
			<table className="bf-data-table">
				<thead><tr>
					<SortTh id="branch" label="Filial" sort={sort} onSort={toggle} />
					<SortTh id="number" label="Jönatma" sort={sort} onSort={toggle} />
					<th>Kitoblar</th>
					<SortTh id="shipped" label="Yuborilgan" sort={sort} onSort={toggle} />
					<SortTh id="due" label={tab === 'paid' ? 'Tölangan' : 'Muddat'} sort={sort} onSort={toggle} />
					<SortTh id="total" label={tab === 'paid' ? 'Summa' : 'Qoldiq'} sort={sort} onSort={toggle} className="is-num" />
				</tr></thead>
				<tbody>{shown.map(item => {
					const status = paymentState(item, now)
					const partial = !item.paidAt && item.paidAmount > 0
					return <tr key={item.id}>
						<td><span className="bf-strong">{branchName(state, item.branchId)}</span></td>
						<td><span className="bf-id">{item.number}</span></td>
						<td className="bf-cell-books" title={summarize(state, item.lines, 10)}>{summarize(state, item.lines, 1)}</td>
						<td className="bf-nowrap">{fmtDate(item.shippedAt)}{!item.receivedAt && <span className="bf-tag is-warn" title="Filial hali qabul qilmagan">Yölda</span>}</td>
						<td className="bf-nowrap"><span className={`bf-due is-${status}`}>{item.paidAt ? fmtDate(item.paidAt) : `${fmtDate(item.dueDate)} · ${dueLabel(item, now)}`}</span></td>
						<td className="is-num bf-nowrap"><b>{formatSum(item.paidAt ? shipmentTotal(item) : shipmentDue(item))}</b> <small className="bf-faint">söm</small>{partial && <small className="bf-sub">{formatSum(shipmentTotal(item))} dan {formatSum(item.paidAmount)} tölangan</small>}</td>
					</tr>
				})}</tbody>
			</table>
			{shown.length === 0 && <div className="bf-empty">Bu bölimda jönatma yöq.</div>}
		</div>

		{rejecting && <Modal kicker="FILIAL PULI" title="Pulni olmadim" onClose={() => setRejecting(null)}>
			<form onSubmit={event => { event.preventDefault(); void decide(rejecting, false, reason) }}>
				<p className="bf-note">{branchName(state, rejecting.branchId)} · {formatSum(rejecting.amount)} söm. Filialga sababi yuboriladi, qarz kamaymaydi.</p>
				<label className="bf-field"><span className="bf-field-label">Sababi</span><input required autoFocus maxLength={300} value={reason} onChange={event => setReason(event.target.value)} placeholder="Masalan, pul kam keldi" /></label>
				<footer className="bf-modal-foot">
					<button type="button" className="bf-btn is-ghost" onClick={() => setRejecting(null)}>Bekor qiliş</button>
					<button type="submit" className="bf-btn" disabled={!reason.trim()}>Yuboriş</button>
				</footer>
			</form>
		</Modal>}

		{editingTerm && <Modal kicker="SOZLAMA" title="Standart tölov muddati" onClose={() => setEditingTerm(false)}>
			<form onSubmit={saveTerm}>
				<p className="bf-note">Kitob yuborilganda filialga beriladigan muddat. Har bir yuborişda uni özgartiriş mumkin.</p>
				<label className="bf-field"><span className="bf-field-label">Muddat (kun)</span><input required autoFocus type="number" min={1} max={120} value={term} onChange={event => setTerm(event.target.value)} /></label>
				<footer className="bf-modal-foot">
					<button type="button" className="bf-btn is-ghost" onClick={() => setEditingTerm(false)}>Bekor qiliş</button>
					<button type="submit" className="bf-btn" disabled={Number(term) === state.paymentTermDays}>Saqlaş</button>
				</footer>
			</form>
		</Modal>}
	</div>
}
