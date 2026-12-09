import { useCallback, useEffect, useMemo, useState } from 'react'
import { ArrowRight, Check, Layers, Search } from 'lucide-react'

import { LineTabs } from '../bookflow/controls'
import { Status } from '../bookflow/track'
import { PageHead } from '../bookflow/ui'
import { adminApi } from '../services/adminApi'
import { NEXT_ACTION_LABEL, NEXT_SHORT_LABEL, ORDER_STAGES, STATUS_LABEL, isTerminal } from './orderStatus'
import { STATUS_ICON, STATUS_TONE } from './stages'
import type { OrderStatus, OrderStatusFilter } from './types'

type PrintOrderLine = { bookId: string; title: string; quantity: number }
type PrintOrderRow = {
	id: string
	number: string
	createdAt: string
	status: OrderStatus
	note: string
	receivedAt: string | null
	lines: PrintOrderLine[]
	forBranches: string[]
}

const copies = (order: PrintOrderRow) => order.lines.reduce((sum, line) => sum + line.quantity, 0)
const dateLabel = (iso: string) => new Date(iso).toLocaleDateString('uz-UZ')

/** Ombor mudirining tipografiyaga bergan buyurtmalari: nashriyot xodimi bosqichni shu yerdan siljitadi. */
export default function PrintOrdersPage() {
	const [orders, setOrders] = useState<PrintOrderRow[]>([])
	const [loaded, setLoaded] = useState(false)
	const [error, setError] = useState('')
	const [busy, setBusy] = useState<string | null>(null)
	const [tab, setTab] = useState<OrderStatusFilter>('all')
	const [query, setQuery] = useState('')

	const load = useCallback(async () => {
		try {
			setOrders(await adminApi<PrintOrderRow[]>('/bookflow/print-orders'))
			setError('')
		} catch (cause) {
			setError(cause instanceof Error ? cause.message : 'Buyurtmalarni yuklab bo‘lmadi.')
		} finally {
			setLoaded(true)
		}
	}, [])

	useEffect(() => {
		void load()
		const timer = window.setInterval(() => void load(), 30_000)
		window.addEventListener('focus', load)
		return () => {
			window.clearInterval(timer)
			window.removeEventListener('focus', load)
		}
	}, [load])

	async function advance(order: PrintOrderRow) {
		if (isTerminal(order.status) || busy) return
		setBusy(order.id)
		try {
			await adminApi(`/bookflow/print-orders/${order.id}/advance`, { method: 'POST' })
			await load()
		} catch (cause) {
			setError(cause instanceof Error ? cause.message : 'Bosqichni o‘zgartirib bo‘lmadi.')
		} finally {
			setBusy(null)
		}
	}

	const counts = useMemo(() => {
		const base = { all: orders.length, new: 0, preparing: 0, ready: 0, delivering: 0, delivered: 0 } as Record<OrderStatusFilter, number>
		for (const order of orders) base[order.status] += 1
		return base
	}, [orders])

	const needle = query.trim().toLowerCase()
	const shown = useMemo(() => orders.filter(order => (tab === 'all' || order.status === tab)
		&& (!needle || order.number.toLowerCase().includes(needle) || order.note.toLowerCase().includes(needle) || order.lines.some(line => line.title.toLowerCase().includes(needle)))), [orders, tab, needle])

	return <div className="bf-view">
		<PageHead title="Ombor buyurtmalari" sub={counts.new > 0 ? `${counts.new} ta yangi buyurtma bosib chiqarishni kutmoqda` : 'Ombor mudiri tipografiyaga bergan buyurtmalar va ularning bosqichlari'} />

		<LineTabs value={tab} onChange={setTab} tabs={[
			{ key: 'all' as OrderStatusFilter, label: 'Barchasi', icon: Layers, count: counts.all },
			...ORDER_STAGES.map(status => ({ key: status as OrderStatusFilter, label: STATUS_LABEL[status], icon: STATUS_ICON[status], count: counts[status] })),
		]} />

		<div className="bf-toolbar">
			<label className="bf-search"><Search size={13} /><input type="search" placeholder="Buyurtma, kitob yoki izoh" value={query} onChange={event => setQuery(event.target.value)} aria-label="Qidirish" /></label>
		</div>

		{error && <div className="pp-alert" role="alert"><p><strong>Xatolik</strong> · {error}</p><button type="button" className="bf-btn is-ghost is-quiet" onClick={() => void load()}>Qayta urinish</button></div>}

		<div className="bf-table-wrap">
			<table className="bf-data-table is-dense">
				<thead><tr><th>Buyurtma</th><th>Holat</th><th>Kitoblar</th><th>Nusxa</th><th className="bf-col-act"><span className="bf-sr">Amallar</span></th></tr></thead>
				<tbody>{shown.map(order => <tr key={order.id}>
					<td><span className="bf-id">{order.number}</span><small className="pp-sub">{dateLabel(order.createdAt)}{order.forBranches.length > 0 ? ` · ${[...new Set(order.forBranches)].join(', ')} so‘rovi uchun` : ''}{order.note ? ` · ${order.note}` : ''}</small></td>
					<td><Status tone={STATUS_TONE[order.status]} icon={STATUS_ICON[order.status]}>{STATUS_LABEL[order.status]}</Status></td>
					<td className="bf-cell-books" title={order.lines.map(line => `${line.title} × ${line.quantity}`).join(', ')}>{order.lines[0]?.title}{order.lines.length > 1 && <span className="bf-tag">+{order.lines.length - 1}</span>}</td>
					<td>{copies(order)}</td>
					<td className="bf-col-act"><div className="bf-row-actions">
						{isTerminal(order.status)
							? <span className="pp-done"><Check size={13} /> {order.receivedAt ? 'Omborga qabul qilindi' : 'Yetkazildi'}</span>
							: <button type="button" className="bf-btn is-dark is-quiet" disabled={busy === order.id} onClick={() => void advance(order)}><span title={NEXT_ACTION_LABEL[order.status]}>{NEXT_SHORT_LABEL[order.status]}</span> <ArrowRight size={12} /></button>}
					</div></td>
				</tr>)}</tbody>
			</table>
			{shown.length === 0 && <div className="bf-empty">{!loaded ? 'Yuklanmoqda…' : orders.length === 0 ? 'Hali ombor buyurtmasi yo‘q.' : 'Qidiruv yoki holat bo‘yicha buyurtma topilmadi.'}</div>}
		</div>
		<footer className="bf-tablefoot"><span>{shown.length} ta buyurtma</span><span>{shown.reduce((sum, order) => sum + copies(order), 0)} nusxa</span></footer>
	</div>
}
