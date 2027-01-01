import { useMemo, useState } from 'react'
import { ArrowRight, Check, Layers, PackageOpen, Search } from 'lucide-react'

import { LineTabs } from '../bookflow/controls'
import { Status } from '../bookflow/track'
import { PageHead } from '../bookflow/ui'
import { adminApi } from '../services/adminApi'
import { formatSum } from '../bookflow/selectors'
import { printCopies, printTotal, usePrintOrders, type PrintOrderRow } from './usePrintOrders'
import { NEXT_ACTION_LABEL, NEXT_SHORT_LABEL, ORDER_STAGES, STATUS_LABEL, isTerminal } from './orderStatus'
import { STATUS_ICON, STATUS_TONE } from './stages'
import type { OrderStatusFilter } from './types'
import { dmy } from '../services/dates'
import { hasText } from '../lib/alphabetFold'

const dateLabel = (iso: string) => dmy(new Date(iso))

/** Ombor mudirining tipografiyaga bergan buyurtmalari: nashriyot xodimi bosqichni shu yerdan siljitadi. */
export default function PrintOrdersPage() {
	const { orders, loaded, error, load, setError } = usePrintOrders()
	const [busy, setBusy] = useState<string | null>(null)
	const [tab, setTab] = useState<OrderStatusFilter>('all')
	const [query, setQuery] = useState('')

	async function advance(order: PrintOrderRow) {
		if (isTerminal(order.status) || busy) return
		setBusy(order.id)
		try {
			await adminApi(`/bookflow/print-orders/${order.id}/advance`, { method: 'POST' })
			await load()
		} catch (cause) {
			setError(cause instanceof Error ? cause.message : 'Bosqiçni özgartirib bölmadi.')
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
	// "Jarayonda" tabi tayyorlanayotgan va tayyor buyurtmalarni birga ko'rsatadi: 6 ta tab o'rniga 5 ta, bir qatorda.
	const shown = useMemo(() => orders.filter(order => (tab === 'all' || order.status === tab || (tab === 'preparing' && order.status === 'ready'))
		&& (!needle || hasText(order.number, needle) || hasText(order.note, needle) || order.lines.some(line => hasText(line.title, needle)))), [orders, tab, needle])

	return <div className="bf-view">
		<PageHead icon={PackageOpen} title="Buyurtmalar" sub={counts.new > 0 ? `${counts.new} ta yangi buyurtma bosib çiqarişni kutmoqda` : undefined} />

		<LineTabs value={tab} onChange={setTab} tabs={[
			{ key: 'all' as OrderStatusFilter, label: 'Barçasi', icon: Layers, count: counts.all },
			...ORDER_STAGES.filter(status => status !== 'ready').map(status => ({ key: status as OrderStatusFilter, label: status === 'preparing' ? 'Jarayonda' : status === 'delivering' ? 'Yölda' : STATUS_LABEL[status], icon: STATUS_ICON[status], count: status === 'preparing' ? counts.preparing + counts.ready : counts[status] })),
		]} />

		<div className="bf-toolbar">
			<label className="bf-search"><Search size={13} /><input type="search" placeholder="Buyurtma, kitob yoki izoh" value={query} onChange={event => setQuery(event.target.value)} aria-label="Qidiriş" /></label>
		</div>

		{error && <div className="pp-alert" role="alert"><p><strong>Xatolik</strong> · {error}</p><button type="button" className="bf-btn is-ghost is-quiet" onClick={() => void load()}>Qayta uriniş</button></div>}

		<div className="bf-table-wrap">
			<table className="bf-data-table is-dense">
				<thead><tr><th>Buyurtma</th><th>Holat</th><th>Kitoblar</th><th className="is-num">Nusxa</th><th className="is-num">Summa</th><th className="bf-col-act"><span className="bf-sr">Amallar</span></th></tr></thead>
				<tbody>{shown.map(order => <tr key={order.id}>
					<td><span className="bf-id">{order.number}</span><small className="pp-sub">{dateLabel(order.createdAt)}{order.forBranches.length > 0 ? ` · ${[...new Set(order.forBranches)].join(', ')} sörovi uçun` : ''}{order.note ? ` · ${order.note}` : ''}</small></td>
					<td><Status tone={STATUS_TONE[order.status]} icon={STATUS_ICON[order.status]}>{STATUS_LABEL[order.status]}</Status></td>
					<td className="bf-cell-books" title={order.lines.map(line => `${line.title} × ${line.quantity}`).join(', ')}>{order.lines[0]?.title}{order.lines.length > 1 && <span className="bf-tag">+{order.lines.length - 1}</span>}</td>
					<td className="is-num">{printCopies(order)}</td>
					<td className="is-num bf-nowrap">{formatSum(printTotal(order))}</td>
					<td className="bf-col-act"><div className="bf-row-actions">
						{isTerminal(order.status)
							? <span className="pp-done"><Check size={13} /> {order.receivedAt ? 'Omborga qabul qilindi' : 'Yetkazildi'}</span>
							: <button type="button" className="bf-btn is-dark is-quiet" disabled={busy === order.id} onClick={() => void advance(order)}><span title={NEXT_ACTION_LABEL[order.status]}>{NEXT_SHORT_LABEL[order.status]}</span> <ArrowRight size={12} /></button>}
					</div></td>
				</tr>)}</tbody>
			</table>
			{shown.length === 0 && <div className="bf-empty">{!loaded ? 'Yuklanmoqda…' : orders.length === 0 ? 'Hali ombor buyurtmasi yöq.' : 'Qidiruv yoki holat böyiça buyurtma topilmadi.'}</div>}
		</div>
		<footer className="bf-tablefoot"><span>{shown.length} ta buyurtma</span><span>{shown.reduce((sum, order) => sum + printCopies(order), 0)} nusxa</span></footer>
	</div>
}
