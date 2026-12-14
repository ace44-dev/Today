import { useMemo, useState, type FormEvent } from 'react'
import { CheckCircle2, CircleDollarSign, HandCoins, Layers, ReceiptText, Truck, Undo2, Wallet } from 'lucide-react'

import { confirmAction } from './confirmStore'
import { LineTabs, RowMenu } from './controls'
import { fmtDate } from './format'
import { formatSum, isoDate } from './selectors'
import type { ActionResult, SupplierLedgerData } from './types'
import { Kpi, Modal, PageHead } from './ui'
import { supplierActions, useSupplier } from './useSupplier'
import MoneyInput from '../components/MoneyInput';

type Report = (pending: ActionResult | Promise<ActionResult>, success: string) => Promise<boolean>
type Tab = 'open' | 'paid' | 'transit'

/**
 * Nashriyot bilan hisob-kitob. Ombor (`report` bilan) to'lovni yozadi va bekor qiladi;
 * nashriyot (`report`siz) faqat ko'radi: to'lagan tomon yozadi, qabul qiluvchi tomon o'zgartira olmaydi.
 */
export default function SupplierLedger({ report }: { report?: Report }) {
	const { data, error, reload } = useSupplier()
	const center = Boolean(report)
	if (!data) return <div className="bf-view"><PageHead icon={ReceiptText} title={center ? 'Nashriyot hisobi' : 'Hisob-kitob'} />{error ? <div className="bf-alert" role="alert"><span>{error}</span><button type="button" className="bf-link" onClick={() => void reload()}>Qayta urinish</button></div> : <div className="bf-empty">Yuklanmoqda…</div>}</div>
	return <Body data={data} report={report} reload={reload} error={error} />
}

function Body({ data, report, reload, error }: { data: SupplierLedgerData; report?: Report; reload: () => Promise<void>; error: string }) {
	const center = Boolean(report)
	const [tab, setTab] = useState<Tab>('open')
	const [paying, setPaying] = useState(false)

	const lists = useMemo(() => ({
		open: data.orders.filter(order => order.receivedAt && !order.paidAt),
		paid: data.orders.filter(order => order.paidAt && order.receivedAt),
		transit: data.orders.filter(order => !order.receivedAt),
	}), [data.orders])

	async function voidPayment(id: string, label: string) {
		if (!report) return
		if (await confirmAction({ title: 'To‘lovni bekor qilish', message: `${label} to‘lovini bekor qilasizmi? Qarz qaytadi.`, confirmLabel: 'Bekor qilish', danger: true }) && await report(supplierActions.void(id), 'To‘lov bekor qilindi.')) await reload()
	}

	return <div className="bf-view">
		<PageHead icon={ReceiptText} title={center ? 'Nashriyot hisobi' : 'Hisob-kitob'}>
			{center && <button type="button" className="bf-btn" onClick={() => setPaying(true)} disabled={data.debt <= 0}><HandCoins size={14} /> To‘lov yozish</button>}
		</PageHead>

		{error && <div className="bf-alert" role="alert"><span>{error}</span><button type="button" className="bf-link" onClick={() => void reload()}>Qayta urinish</button></div>}

		<section className="bf-kpis is-three" aria-label="Hisob ko‘rsatkichlari">
			<Kpi hero label={center ? 'NASHRIYOTGA QARZ' : 'TODAY SIZGA QARZ'} value={formatSum(data.debt)} unit="so‘m" icon={<CircleDollarSign size={14} />} foot={<>{lists.open.length} ta buyurtma to‘lanmagan</>} />
			<Kpi label="TO‘LANGAN" value={formatSum(data.paid)} unit="so‘m" icon={<Wallet size={14} />} foot={<>{data.payments.length} ta to‘lov</>} />
			<Kpi label={center ? 'YO‘LDA' : 'YETKAZILMAGAN'} value={formatSum(data.pending)} unit="so‘m" icon={<Truck size={14} />} foot={<>{lists.transit.length} ta buyurtma hali omborga kelmagan</>} />
		</section>

		<section className="bf-panel">
			<header className="bf-panel-head"><h2>{center ? 'Nashriyotga to‘lovlar' : 'Qabul qilingan to‘lovlar'}</h2><span className="bf-faint">{data.payments.length} ta</span></header>
			<div className="bf-table-wrap bf-scroll">
				<table className="bf-data-table is-flush is-fixed">
					<colgroup><col style={{ width: '22%' }} /><col style={{ width: '48%' }} /><col style={{ width: '24%' }} /><col style={{ width: '6%' }} /></colgroup>
					<thead><tr><th>Sana</th><th>Izoh</th><th className="is-num">Summa</th><th className="bf-col-act"><span className="bf-sr">Amallar</span></th></tr></thead>
					<tbody>{data.payments.map(item => <tr key={item.id}>
						<td className="bf-nowrap">{fmtDate(item.paidOn)}</td>
						<td className="bf-cell-books" title={item.note || undefined}>{item.note || <span className="bf-faint">—</span>}{item.by && <small className="bf-sub">{item.by}</small>}</td>
						<td className="is-num bf-nowrap"><b>{formatSum(item.amount)}</b> <small className="bf-faint">so‘m</small></td>
						<td className="bf-col-act">{center && <RowMenu items={[{ label: 'To‘lovni bekor qilish', icon: Undo2, danger: true, onClick: () => voidPayment(item.id, `${fmtDate(item.paidOn)} · ${formatSum(item.amount)} so‘m`) }]} />}</td>
					</tr>)}</tbody>
				</table>
				{data.payments.length === 0 && <div className="bf-empty">Hali to‘lov yozilmagan.</div>}
			</div>
		</section>

		<LineTabs value={tab} onChange={setTab} tabs={[
			{ key: 'open', label: 'To‘lanmagan', icon: Layers, count: lists.open.length },
			{ key: 'paid', label: 'To‘langan', icon: CheckCircle2, count: lists.paid.length },
			{ key: 'transit', label: center ? 'Yo‘lda' : 'Yetkazilmagan', icon: Truck, count: lists.transit.length },
		]} />

		<div className="bf-table-wrap">
			<table className="bf-data-table">
				<thead><tr><th>Buyurtma</th><th>Holat</th><th className="is-num">Summa</th><th className="is-num">To‘langan</th><th className="is-num">Qoldiq</th></tr></thead>
				<tbody>{lists[tab].map(order => {
					const left = Math.max(order.total - order.paid, 0)
					return <tr key={order.id}>
						<td><span className="bf-id">{order.number}</span><small className="bf-sub">{order.receivedAt ? `omborga keldi ${fmtDate(order.receivedAt)}` : fmtDate(order.createdAt)}</small></td>
						<td>{order.receivedAt ? <span className="bf-tag">Qabul qilingan</span> : <span className="bf-tag is-warn">Yo‘lda</span>}</td>
						<td className="is-num bf-nowrap">{formatSum(order.total)}</td>
						<td className="is-num bf-nowrap">{order.receivedAt ? formatSum(order.paid) : <span className="bf-faint">—</span>}</td>
						<td className="is-num bf-nowrap">{order.receivedAt ? (left > 0 ? <b>{formatSum(left)}</b> : <span className="bf-faint">0</span>) : <span className="bf-faint">kelganda hisoblanadi</span>}</td>
					</tr>
				})}</tbody>
			</table>
			{lists[tab].length === 0 && <div className="bf-empty">{tab === 'open' ? 'To‘lanmagan buyurtma yo‘q.' : tab === 'paid' ? 'Hali to‘liq to‘langan buyurtma yo‘q.' : 'Yo‘ldagi buyurtma yo‘q.'}</div>}
		</div>

		{paying && report && <PayModal debt={data.debt} report={report} onClose={() => setPaying(false)} onDone={reload} />}
	</div>
}

function PayModal({ debt, report, onClose, onDone }: { debt: number; report: Report; onClose: () => void; onDone: () => Promise<void> }) {
	const [amount, setAmount] = useState(String(debt))
	const [paidOn, setPaidOn] = useState(isoDate(new Date()))
	const [note, setNote] = useState('')

	async function submit(event: FormEvent) {
		event.preventDefault()
		if (await report(supplierActions.pay(Number(amount), paidOn, note), 'To‘lov yozildi, qarz kamaydi.')) {
			await onDone()
			onClose()
		}
	}

	return <Modal kicker="NASHRIYOTGA" title="To‘lov yozish" onClose={onClose}>
		<form onSubmit={submit}>
			<p className="bf-note">Nashriyot oldidagi qarz: <b>{formatSum(debt)} so‘m</b>. Pul tizim orqali o‘tmaydi, bu yerga faqat to‘langani yoziladi.</p>
			<label className="bf-field"><span className="bf-field-label">Summa (so‘m)</span><MoneyInput decimals required autoFocus min={1} max={debt} value={amount} onChange={event => setAmount(event.target.value)} /></label>
			<label className="bf-field"><span className="bf-field-label">Sana</span><input required type="date" max={isoDate(new Date())} value={paidOn} onChange={event => setPaidOn(event.target.value)} /></label>
			<label className="bf-field"><span className="bf-field-label">Izoh <span className="bf-optional">(ixtiyoriy)</span></span><input value={note} onChange={event => setNote(event.target.value)} maxLength={300} placeholder="Masalan, naqd, bank orqali" /></label>
			<footer className="bf-modal-foot">
				<button type="button" className="bf-btn is-ghost" onClick={onClose}>Bekor qilish</button>
				<button type="submit" className="bf-btn"><HandCoins size={14} /> Yozish</button>
			</footer>
		</form>
	</Modal>
}
