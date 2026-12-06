import { useMemo, useState } from 'react'
import { AlertTriangle, CheckCircle2, Pencil, Plus, Trash2 } from 'lucide-react'

import { RowMenu } from '../bookflow/controls'
import { PageHead } from '../bookflow/ui'
import PaymentModal, { type PaymentTarget } from './components/PaymentModal'
import { usePublisherData } from './PublisherDataContext'
import { formatCalendarDate, formatSum, orderTotal } from './orderStatus'

export default function AccountsPage() {
	const { orders, payments, removePayment } = usePublisherData()
	const [target, setTarget] = useState<PaymentTarget | null>(null)

	const branches = useMemo(() => [...new Set([...orders.map(order => order.branch), ...payments.map(payment => payment.branch)])].sort(), [orders, payments])
	const accounts = useMemo(() => branches.map(branch => {
		const billed = orders.filter(order => order.branch === branch).reduce((sum, order) => sum + orderTotal(order), 0)
		const paid = payments.filter(payment => payment.branch === branch).reduce((sum, payment) => sum + payment.amount, 0)
		return { branch, billed, paid, due: Math.max(billed - paid, 0), credit: Math.max(paid - billed, 0) }
	}).sort((a, b) => b.due - a.due), [branches, orders, payments])

	const dueTotal = accounts.reduce((sum, item) => sum + item.due, 0)
	const creditTotal = accounts.reduce((sum, item) => sum + item.credit, 0)
	const recent = payments.slice(0, 8)

	function confirmRemove(id: string, branch: string, amount: number) {
		if (window.confirm(`${branch}: ${formatSum(amount)} so‘mlik to‘lov o‘chirilsinmi?`)) void removePayment(id)
	}

	return <div className="bf-view">
		<PageHead title="Hisob-kitob" sub="Today sizga qancha qarz va qancha to‘ladi">
			<button type="button" className="bf-btn" onClick={() => setTarget({})} disabled={branches.length === 0}><Plus size={14} /> To‘lov kiritish</button>
		</PageHead>

		{dueTotal > 0
			? <div className="pp-bigdebt"><AlertTriangle size={22} /><div><small>TODAY SIZGA QARZ</small><b>{formatSum(dueTotal)} so‘m</b></div></div>
			: <div className="pp-bigdebt is-ok"><CheckCircle2 size={22} /><div><small>TODAY QARZI</small><b>Qarz yo‘q{creditTotal > 0 ? ` · ${formatSum(creditTotal)} so‘m avans` : ''}</b></div></div>}

		<section className="bf-panel">
			<header className="bf-panel-head"><h2>Filiallar</h2></header>
			<div className="bf-table-wrap">
				<table className="bf-data-table is-flush">
					<thead><tr><th>Filial</th><th className="is-num">Jami hisob</th><th className="is-num">To‘langan</th><th className="is-num">Qarz</th><th className="bf-col-act"><span className="bf-sr">Amallar</span></th></tr></thead>
					<tbody>{accounts.map(item => <tr key={item.branch}>
						<td><span className="pp-branch"><i>{item.branch.slice(0, 1)}</i><b>{item.branch}</b></span></td>
						<td className="is-num">{formatSum(item.billed)}</td>
						<td className="is-num">{formatSum(item.paid)}</td>
						<td className="is-num"><span className={`pp-due${item.due === 0 ? ' is-ok' : ''}`}>{item.due ? formatSum(item.due) : item.credit ? `${formatSum(item.credit)} avans` : 'Yopilgan'}</span></td>
						<td className="bf-col-act"><button type="button" className="bf-btn is-dark is-quiet" onClick={() => setTarget({ branch: item.branch })}><Plus size={12} /> To‘lov</button></td>
					</tr>)}</tbody>
				</table>
				{accounts.length === 0 && <div className="bf-empty">Hali buyurtma yoki to‘lov yo‘q.</div>}
			</div>
		</section>

		<section className="bf-panel">
			<header className="bf-panel-head"><h2>Oxirgi to‘lovlar</h2><span className="bf-faint">{payments.length} ta</span></header>
			<div className="bf-table-wrap">
				<table className="bf-data-table is-flush">
					<tbody>{recent.map(payment => <tr key={payment.id}>
						<td className="bf-nowrap">{formatCalendarDate(new Date(`${payment.date}T12:00:00`))}</td>
						<td>{payment.branch}</td>
						<td className="is-num"><b className="pp-plus">+{formatSum(payment.amount)}</b></td>
						<td className="bf-col-act"><RowMenu items={[
							{ label: 'Tahrirlash', icon: Pencil, onClick: () => setTarget({ payment }) },
							{ label: 'O‘chirish', icon: Trash2, danger: true, onClick: () => confirmRemove(payment.id, payment.branch, payment.amount) },
						]} /></td>
					</tr>)}</tbody>
				</table>
				{payments.length === 0 && <div className="bf-empty">Hali to‘lov yozilmagan.</div>}
			</div>
		</section>

		{target && <PaymentModal target={target} branches={branches} onClose={() => setTarget(null)} />}
	</div>
}
