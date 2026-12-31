import { useEffect, useState, type FormEvent } from 'react'
import { AlertTriangle, CalendarClock, CheckCircle2, CircleDollarSign, Clock, HandCoins, Hourglass, ReceiptText, Undo2 } from 'lucide-react'

import { adminApi } from '../../services/adminApi'
import MoneyInput from '../../components/MoneyInput'
import DayInput from '../../components/DayInput'
import { confirmAction } from '../confirmStore'
import type { PayReceiver } from '../types'
import { receiverLabel } from '../incoming'

import { useBookflow } from '../useBookflow'
import { branchDebt, dueLabel, formatSum, handedOverTotal, isoDate, overdueShipments, paymentState, shipmentDue, shipmentTotal } from '../selectors'
import { Kpi, Modal, PageHead } from '../ui'
import { LineTabs, SortTh } from '../controls'
import { useSort } from '../hooks'
import { fmtDate, summarize } from '../format'

type Tab = 'open' | 'paid'

export default function BranchPayments() {
	const { state, branchId, now, actions, report } = useBookflow()
	const [tab, setTab] = useState<Tab>('open')
	const [giving, setGiving] = useState(false)
	const [receivers, setReceivers] = useState<PayReceiver[]>([])
	const [receiver, setReceiver] = useState('warehouse:')
	const [amount, setAmount] = useState('')
	const [paidOn, setPaidOn] = useState(() => isoDate(new Date()))
	const [note, setNote] = useState('')
	useEffect(() => {
		if (!branchId) return
		adminApi<PayReceiver[]>(`/bookflow/payments/receivers?branchId=${encodeURIComponent(branchId)}`).then(setReceivers).catch(() => setReceivers([]))
	}, [branchId])
	const requests = (state.paymentRequests ?? []).filter(item => item.branchId === branchId)
	const waiting = requests.filter(item => item.status === 'pending').reduce((sum, item) => sum + item.amount, 0)
	const mine = state.shipments.filter(item => item.branchId === branchId)
	const open = mine.filter(item => !item.paidAt)
	const paid = mine.filter(item => item.paidAt)
	const myPayments = state.payments.filter(item => item.branchId === branchId)
	const overdue = overdueShipments(mine, now)
	const debt = branchDebt(mine, branchId)
	const free = Math.max(0, debt - waiting)

	function startGiving() {
		setReceiver('warehouse:')
		setAmount(free > 0 ? String(free) : '')
		setPaidOn(isoDate(now))
		setNote('')
		setGiving(true)
	}

	async function submit(event: FormEvent) {
		event.preventDefault()
		const [kind, userId] = receiver.split(':')
		if (await report(actions.recordPayment(branchId, Number(amount), paidOn, note, { kind, userId: userId ? Number(userId) : null }), 'Berdim deb yozildi. Oluvçi «oldim» desa qarz kamayadi.')) setGiving(false)
	}

	async function takeBack(id: string, label: string) {
		if (await confirmAction({ title: 'Qaytarib oliş', message: `${label}: «berdim» yozuvini öçirasizmi?`, confirmLabel: 'Öçiriş', danger: true })) await report(actions.voidPayment(id), 'Yozuv öçirildi.')
	}
	const next = [...open].sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0]
	const { sorted: shown, sort, toggle } = useSort(tab === 'open' ? open : paid, {
		number: item => item.number,
		shipped: item => new Date(item.shippedAt).getTime(),
		due: item => item.dueDate,
		total: item => (item.paidAt ? shipmentTotal(item) : shipmentDue(item)),
	}, tab === 'open' ? { key: 'due', dir: 'asc' } : { key: 'shipped', dir: 'desc' })

	return <div className="bf-view">
		<PageHead icon={ReceiptText} title="Kitob puli">
			<button type="button" className="bf-btn" onClick={startGiving} disabled={free <= 0} title={free <= 0 ? (debt > 0 ? 'Hamma qarz uçun pul berilgan, tasdiqni kuting' : 'Qarz yöq') : undefined}><HandCoins size={14} /> Pul berdim</button>
		</PageHead>

		<div className="bf-kpis is-two" aria-label="Qarz körsatkiçlari">
			<Kpi hero label="JAMI QARZ" value={formatSum(debt)} unit="söm" icon={<CircleDollarSign size={14} />} foot={<>{open.length} ta jönatma tölanmagan</>} />
			{overdue.length > 0 || !next
				? <Kpi danger={overdue.length > 0} label="MUDDATI ÖTGAN" value={formatSum(overdue.reduce((sum, item) => sum + shipmentDue(item), 0))} unit="söm" icon={<AlertTriangle size={14} />} foot={<>{overdue.length} ta jönatma keçikkan</>} />
				: <Kpi label="ENG YAQIN MUDDAT" value={fmtDate(next.dueDate)} icon={<CalendarClock size={14} />} foot={<>{dueLabel(next, now)} · {formatSum(shipmentDue(next))} söm</>} />}
		</div>
		{requests.length > 0 && <section className="bf-panel">
			<header className="bf-panel-head"><h2>Berdim deyilgan pullar</h2>{waiting > 0 && <span className="bf-faint">Tasdiq kutmoqda: <b>{formatSum(waiting)}</b> söm</span>}</header>
			<div className="bf-table-wrap">
				<table className="bf-data-table is-flush">
					<thead><tr><th>Sana</th><th>Kimga</th><th>Holat</th><th className="is-num">Summa</th><th className="bf-col-act"><span className="bf-sr">Amallar</span></th></tr></thead>
					<tbody>{requests.map(item => <tr key={item.id}>
						<td className="bf-nowrap">{fmtDate(item.paidOn)}</td>
						<td>{receiverLabel(item)}</td>
						<td>{item.status === 'pending'
							? <span className="bf-tag is-warn"><Hourglass size={10} /> Oldim deyişini kutmoqda</span>
							: <span className="bf-tag is-danger" title={item.rejectNote}>Olmadim: {item.rejectNote || 'sabab yozilmagan'}</span>}</td>
						<td className="is-num bf-nowrap"><b>{formatSum(item.amount)}</b> <small className="bf-faint">söm</small></td>
						<td className="bf-col-act">{item.status === 'pending' && <button type="button" className="bf-btn is-ghost is-quiet" title="Xato yozilgan bölsa öçiring" onClick={() => takeBack(item.id, `${fmtDate(item.paidOn)} · ${formatSum(item.amount)} söm`)}><Undo2 size={12} /> Öçiriş</button>}</td>
					</tr>)}</tbody>
				</table>
			</div>
		</section>}

		<div>
			<section className="bf-panel">
				<header className="bf-panel-head"><h2>Olindi deyilgan pullar</h2><span className="bf-faint">Jami <b>{formatSum(handedOverTotal(state.payments, branchId))}</b> söm</span></header>
				<div className="bf-table-wrap bf-scroll">
					<table className="bf-data-table is-flush is-fixed">
						<colgroup><col style={{ width: '22%' }} /><col style={{ width: '48%' }} /><col style={{ width: '30%' }} /></colgroup>
						<thead><tr><th>Sana</th><th>Kim oldi</th><th className="is-num">Summa</th></tr></thead>
						<tbody>{myPayments.map(item => <tr key={item.id}>
							<td className="bf-nowrap">{fmtDate(item.paidOn)}</td>
							<td className="bf-cell-books">{receiverLabel(item)}{item.note && <small className="bf-sub">{item.note}</small>}</td>
							<td className="is-num bf-nowrap"><b>{formatSum(item.amount)}</b> <small className="bf-faint">söm</small></td>
						</tr>)}</tbody>
					</table>
					{myPayments.length === 0 && <div className="bf-empty">Hali hech kim «oldim» demagan.</div>}
				</div>
			</section>
		</div>

		<LineTabs value={tab} onChange={setTab} tabs={[
			{ key: 'open', label: 'Tölanmagan', icon: Clock, count: open.length },
			{ key: 'paid', label: 'Tölangan', icon: CheckCircle2, count: paid.length },
		]} />

		<div className="bf-table-wrap">
			<table className="bf-data-table">
				<thead><tr>
					<SortTh id="number" label="Jönatma" sort={sort} onSort={toggle} />
					<th>Kitoblar</th>
					<SortTh id="shipped" label="Yuborilgan" sort={sort} onSort={toggle} />
					<SortTh id="due" label={tab === 'open' ? 'Muddat' : 'Tölangan'} sort={sort} onSort={toggle} />
					<SortTh id="total" label={tab === 'open' ? 'Qoldiq' : 'Summa'} sort={sort} onSort={toggle} className="is-num" />
				</tr></thead>
				<tbody>{shown.map(item => {
					const status = paymentState(item, now)
					const partial = !item.paidAt && item.paidAmount > 0
					return <tr key={item.id}>
						<td><span className="bf-id">{item.number}</span></td>
						<td className="bf-cell-books" title={summarize(state, item.lines, 10)}>{summarize(state, item.lines, 2)}</td>
						<td className="bf-nowrap">{fmtDate(item.shippedAt)}{!item.receivedAt && <span className="bf-tag is-warn" title="Siz hali qabul qilmagansiz">Qabul kutilmoqda</span>}</td>
						<td className="bf-nowrap"><span className={`bf-due is-${status}`}>{item.paidAt ? fmtDate(item.paidAt) : `${fmtDate(item.dueDate)} · ${dueLabel(item, now)}`}</span></td>
						<td className="is-num bf-nowrap"><b>{formatSum(partial ? shipmentDue(item) : shipmentTotal(item))}</b> <small className="bf-faint">söm</small>{partial && <small className="bf-sub">{formatSum(shipmentTotal(item))} dan {formatSum(item.paidAmount)} tölangan</small>}</td>
					</tr>
				})}</tbody>
			</table>
			{shown.length === 0 && <div className="bf-empty">{tab === 'open' ? 'Qarz yöq: hamma narsa tölangan.' : 'Hali tölangan jönatma yöq.'}</div>}
		</div>
		{giving && <Modal kicker="KITOB PULI" title="Pul berdim" onClose={() => setGiving(false)}>
			<form onSubmit={submit}>
				<label className="bf-field"><span className="bf-field-label">Kimga berdingiz</span>
					<select required value={receiver} onChange={event => setReceiver(event.target.value)}>
						{(receivers.length ? receivers : [{ kind: 'warehouse', userId: null, label: 'Ombor' } as PayReceiver]).map(item => <option key={`${item.kind}:${item.userId ?? ''}`} value={`${item.kind}:${item.userId ?? ''}`}>{item.label}</option>)}
					</select>
				</label>
				<label className="bf-field"><span className="bf-field-label">Summa (söm) <span className="bf-optional">berişingiz mumkin: {formatSum(free)}</span></span>
					<MoneyInput decimals required autoFocus min={1} max={free} value={amount} onChange={event => setAmount(event.target.value)} />
				</label>
				<label className="bf-field"><span className="bf-field-label">Sana</span><DayInput required max={isoDate(now)} value={paidOn} onChange={(v) => setPaidOn(v)} /></label>
				<label className="bf-field"><span className="bf-field-label">Izoh <span className="bf-optional">(ixtiyoriy)</span></span><input value={note} onChange={event => setNote(event.target.value)} maxLength={300} placeholder="Masalan, naqd" /></label>
				<p className="bf-note">Oluvçi «oldim» deb tasdiqlaganda qarzingiz kamayadi.</p>
				<footer className="bf-modal-foot">
					<button type="button" className="bf-btn is-ghost" onClick={() => setGiving(false)}>Bekor qiliş</button>
					<button type="submit" className="bf-btn" disabled={free <= 0}><HandCoins size={14} /> Berdim</button>
				</footer>
			</form>
		</Modal>}
	</div>
}
