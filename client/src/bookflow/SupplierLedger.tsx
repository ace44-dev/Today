import { useMemo, useState, type FormEvent } from 'react'
import { Check, CheckCircle2, CircleDollarSign, HandCoins, Hourglass, Layers, ReceiptText, Truck, Undo2, Wallet, X } from 'lucide-react'

import { confirmAction } from './confirmStore'
import { LineTabs, RowMenu } from './controls'
import { fmtDate } from './format'
import { formatSum, isoDate } from './selectors'
import type { ActionResult, SupplierLedgerData, SupplierPayment } from './types'
import { Kpi, Modal, PageHead } from './ui'
import { supplierActions, useSupplier } from './useSupplier'
import MoneyInput from '../components/MoneyInput';
import DayInput from '../components/DayInput';
import { getUserRole } from '../services/auth';

type Report = (pending: ActionResult | Promise<ActionResult>, success: string) => Promise<boolean>
type Tab = 'open' | 'paid' | 'transit'

/**
 * Nashriyot bilan hisob-kitob. Ombor (`report` bilan) "berdim" deydi; nashriyot (`report`siz) "oldim" yoki "olmadim" deydi.
 * Qarz faqat nashriyot "oldim" degandan keyin kamayadi.
 */
export default function SupplierLedger({ report }: { report?: Report }) {
	const { data, error, reload } = useSupplier()
	const center = Boolean(report)
	if (!data) return <div className="bf-view"><PageHead icon={ReceiptText} title={center ? 'Naşriyotga tölov' : 'Ombordan tölov'} />{error ? <div className="bf-alert" role="alert"><span>{error}</span><button type="button" className="bf-link" onClick={() => void reload()}>Qayta uriniş</button></div> : <div className="bf-empty">Yuklanmoqda…</div>}</div>
	return <Body data={data} report={report} reload={reload} error={error} />
}

function Body({ data, report, reload, error }: { data: SupplierLedgerData; report?: Report; reload: () => Promise<void>; error: string }) {
	const center = Boolean(report)
	const [tab, setTab] = useState<Tab>('open')
	const [paying, setPaying] = useState(false)
	const [rejecting, setRejecting] = useState<SupplierPayment | null>(null)
	const [reason, setReason] = useState('')
	const [notice, setNotice] = useState('')
	const requests = data.paymentRequests ?? []
	const awaiting = data.awaiting ?? 0

	async function decide(item: SupplierPayment, accept: boolean, note = '') {
		const result = await supplierActions.decide(item.id, accept, note)
		setNotice(result.ok ? (accept ? 'Oldim: qarz kamaydi.' : 'Omborga «olmadim» deb yuborildi.') : result.error)
		if (result.ok) { setRejecting(null); setReason(''); await reload() }
	}

	async function takeBack(id: string, label: string) {
		if (!report) return
		if (await confirmAction({ title: 'Öçiriş', message: `${label}: «berdim» yozuvini öçirasizmi?`, confirmLabel: 'Öçiriş', danger: true }) && await report(supplierActions.void(id), 'Yozuv öçirildi.')) await reload()
	}

	const lists = useMemo(() => ({
		open: data.orders.filter(order => order.receivedAt && !order.paidAt),
		paid: data.orders.filter(order => order.paidAt && order.receivedAt),
		transit: data.orders.filter(order => !order.receivedAt),
	}), [data.orders])

	async function voidPayment(id: string, label: string) {
		if (!report) return
		if (await confirmAction({ title: 'Tölovni bekor qiliş', message: `${label} tölovini bekor qilasizmi? Qarz qaytadi.`, confirmLabel: 'Bekor qiliş', danger: true }) && await report(supplierActions.void(id), 'Tölov bekor qilindi.')) await reload()
	}

	return <div className="bf-view">
		<PageHead icon={ReceiptText} title={center ? 'Naşriyotga tölov' : 'Ombordan tölov'}>
			{center && <button type="button" className="bf-btn" onClick={() => setPaying(true)} disabled={data.debt - awaiting <= 0}><HandCoins size={14} /> Pul berdim</button>}
		</PageHead>

		{notice && <div className="bf-alert" role="status"><span>{notice}</span><button type="button" className="bf-link" onClick={() => setNotice('')}>Yopiş</button></div>}
		{error && <div className="bf-alert" role="alert"><span>{error}</span><button type="button" className="bf-link" onClick={() => void reload()}>Qayta uriniş</button></div>}

		<section className="bf-kpis is-three" aria-label="Hisob körsatkiçlari">
			<Kpi hero label={center ? 'NAŞRIYOTGA QARZ' : 'TODAY SIZGA QARZ'} value={formatSum(data.debt)} unit="söm" icon={<CircleDollarSign size={14} />} foot={<>{lists.open.length} ta buyurtma tölanmagan</>} />
			<Kpi label="TÖLANGAN" value={formatSum(data.paid)} unit="söm" icon={<Wallet size={14} />} foot={<>{data.payments.length} ta tölov</>} />
			<Kpi label={center ? 'YÖLDA' : 'YETKAZILMAGAN'} value={formatSum(data.pending)} unit="söm" icon={<Truck size={14} />} foot={<>{lists.transit.length} ta buyurtma hali omborga kelmagan</>} />
		</section>

		{requests.length > 0 && <section className="bf-panel">
			<header className="bf-panel-head"><h2>{center ? 'Berdim deyilgan pullar' : 'Ombor «berdim» degan pullar'}</h2><span className="bf-faint">{center ? 'Naşriyot «oldim» desa qarz kamayadi' : 'Pulni olgan bölsangiz «Oldim» ni bosing'}</span></header>
			<div className="bf-table-wrap">
				<table className="bf-data-table is-flush">
					<thead><tr><th>Sana</th><th>Holat</th><th className="is-num">Summa</th><th className="bf-col-act"><span className="bf-sr">Amallar</span></th></tr></thead>
					<tbody>{requests.map(item => <tr key={item.id}>
						<td className="bf-nowrap">{fmtDate(item.paidOn)}{item.note && <small className="bf-sub">{item.note}</small>}</td>
						<td>{item.status === 'pending'
							? <span className="bf-tag is-warn"><Hourglass size={10} /> {center ? 'Oldim deyişini kutmoqda' : 'Sizning tasdiqingizni kutmoqda'}</span>
							: <span className="bf-tag is-danger">Olmadim: {item.rejectNote || 'sabab yozilmagan'}</span>}</td>
						<td className="is-num bf-nowrap"><b>{formatSum(item.amount)}</b> <small className="bf-faint">söm</small></td>
						<td className="bf-nowrap" style={{ textAlign: 'right' }}>{item.status === 'pending' && (center
							? <button type="button" className="bf-btn is-ghost is-quiet" onClick={() => takeBack(item.id, `${fmtDate(item.paidOn)} · ${formatSum(item.amount)} söm`)}><Undo2 size={12} /> Öçiriş</button>
							: <><button type="button" className="bf-btn is-ghost is-quiet" onClick={() => { setRejecting(item); setReason('') }}><X size={12} /> Olmadim</button>{' '}
								<button type="button" className="bf-btn" onClick={() => decide(item, true)}><Check size={14} /> Oldim</button></>)}</td>
					</tr>)}</tbody>
				</table>
			</div>
		</section>}

		<section className="bf-panel">
			<header className="bf-panel-head"><h2>{center ? 'Naşriyot olgan pullar' : 'Olingan pullar'}</h2><span className="bf-faint">{data.payments.length} ta</span></header>
			<div className="bf-table-wrap bf-scroll">
				<table className="bf-data-table is-flush is-fixed">
					<colgroup><col style={{ width: '22%' }} /><col style={{ width: '48%' }} /><col style={{ width: '24%' }} /><col style={{ width: '6%' }} /></colgroup>
					<thead><tr><th>Sana</th><th>Izoh</th><th className="is-num">Summa</th><th className="bf-col-act"><span className="bf-sr">Amallar</span></th></tr></thead>
					<tbody>{data.payments.map(item => <tr key={item.id}>
						<td className="bf-nowrap">{fmtDate(item.paidOn)}</td>
						<td className="bf-cell-books" title={item.note || undefined}>{item.note || <span className="bf-faint">—</span>}{item.by && <small className="bf-sub">{item.by}</small>}</td>
						<td className="is-num bf-nowrap"><b>{formatSum(item.amount)}</b> <small className="bf-faint">söm</small></td>
						<td className="bf-col-act">{center && getUserRole() === 'superadmin' && <RowMenu items={[{ label: 'Tölovni bekor qiliş', icon: Undo2, danger: true, onClick: () => voidPayment(item.id, `${fmtDate(item.paidOn)} · ${formatSum(item.amount)} söm`) }]} />}</td>
					</tr>)}</tbody>
				</table>
				{data.payments.length === 0 && <div className="bf-empty">Hali «oldim» deyilgan pul yöq.</div>}
			</div>
		</section>

		<LineTabs value={tab} onChange={setTab} tabs={[
			{ key: 'open', label: 'Tölanmagan', icon: Layers, count: lists.open.length },
			{ key: 'paid', label: 'Tölangan', icon: CheckCircle2, count: lists.paid.length },
			{ key: 'transit', label: center ? 'Yölda' : 'Yetkazilmagan', icon: Truck, count: lists.transit.length },
		]} />

		<div className="bf-table-wrap">
			<table className="bf-data-table">
				<thead><tr><th>Buyurtma</th><th>Holat</th><th className="is-num">Summa</th><th className="is-num">Tölangan</th><th className="is-num">Qoldiq</th></tr></thead>
				<tbody>{lists[tab].map(order => {
					const left = Math.max(order.total - order.paid, 0)
					return <tr key={order.id}>
						<td><span className="bf-id">{order.number}</span><small className="bf-sub">{order.receivedAt ? `omborga keldi ${fmtDate(order.receivedAt)}` : fmtDate(order.createdAt)}</small></td>
						<td>{order.receivedAt ? <span className="bf-tag">Qabul qilingan</span> : <span className="bf-tag is-warn">Yölda</span>}</td>
						<td className="is-num bf-nowrap">{formatSum(order.total)}</td>
						<td className="is-num bf-nowrap">{order.receivedAt ? formatSum(order.paid) : <span className="bf-faint">—</span>}</td>
						<td className="is-num bf-nowrap">{order.receivedAt ? (left > 0 ? <b>{formatSum(left)}</b> : <span className="bf-faint">0</span>) : <span className="bf-faint">kelganda hisoblanadi</span>}</td>
					</tr>
				})}</tbody>
			</table>
			{lists[tab].length === 0 && <div className="bf-empty">{tab === 'open' ? 'Tölanmagan buyurtma yöq.' : tab === 'paid' ? 'Hali töliq tölangan buyurtma yöq.' : 'Yöldagi buyurtma yöq.'}</div>}
		</div>

		{paying && report && <PayModal debt={Math.max(0, data.debt - awaiting)} report={report} onClose={() => setPaying(false)} onDone={reload} />}
		{rejecting && <Modal kicker="OMBOR PULI" title="Pulni olmadim" onClose={() => setRejecting(null)}>
			<form onSubmit={event => { event.preventDefault(); void decide(rejecting, false, reason) }}>
				<p className="bf-note">{fmtDate(rejecting.paidOn)} · {formatSum(rejecting.amount)} söm. Omborga sababi yuboriladi, qarz kamaymaydi.</p>
				<label className="bf-field"><span className="bf-field-label">Sababi</span><input required autoFocus maxLength={300} value={reason} onChange={event => setReason(event.target.value)} placeholder="Masalan, pul hali kelmadi" /></label>
				<footer className="bf-modal-foot">
					<button type="button" className="bf-btn is-ghost" onClick={() => setRejecting(null)}>Bekor qiliş</button>
					<button type="submit" className="bf-btn" disabled={!reason.trim()}>Yuboriş</button>
				</footer>
			</form>
		</Modal>}
	</div>
}

function PayModal({ debt, report, onClose, onDone }: { debt: number; report: Report; onClose: () => void; onDone: () => Promise<void> }) {
	const [amount, setAmount] = useState(String(debt))
	const [paidOn, setPaidOn] = useState(isoDate(new Date()))
	const [note, setNote] = useState('')

	async function submit(event: FormEvent) {
		event.preventDefault()
		if (await report(supplierActions.pay(Number(amount), paidOn, note), 'Berdim deb yozildi. Naşriyot «oldim» desa qarz kamayadi.')) {
			await onDone()
			onClose()
		}
	}

	return <Modal kicker="NASHRIYOTGA" title="Pul berdim" onClose={onClose}>
		<form onSubmit={submit}>
			<p className="bf-note">Berişingiz mumkin: <b>{formatSum(debt)} söm</b>. Naşriyot «oldim» deb tasdiqlaganda qarz kamayadi.</p>
			<label className="bf-field"><span className="bf-field-label">Summa (söm)</span><MoneyInput decimals required autoFocus min={1} max={debt} value={amount} onChange={event => setAmount(event.target.value)} /></label>
			<label className="bf-field"><span className="bf-field-label">Sana</span><DayInput required max={isoDate(new Date())} value={paidOn} onChange={(v) => setPaidOn(v)} /></label>
			<label className="bf-field"><span className="bf-field-label">Izoh <span className="bf-optional">(ixtiyoriy)</span></span><input value={note} onChange={event => setNote(event.target.value)} maxLength={300} placeholder="Masalan, naqd, bank orqali" /></label>
			<footer className="bf-modal-foot">
				<button type="button" className="bf-btn is-ghost" onClick={onClose}>Bekor qiliş</button>
				<button type="submit" className="bf-btn" disabled={debt <= 0}><HandCoins size={14} /> Berdim</button>
			</footer>
		</form>
	</Modal>
}
