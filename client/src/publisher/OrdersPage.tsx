import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowRight, Check, ClipboardList, Clock, Eye, Layers, Plus, Search, Undo2 } from 'lucide-react'

import { LineTabs, RowMenu } from '../bookflow/controls'
import { Status } from '../bookflow/track'
import { PageHead } from '../bookflow/ui'
import OrderDetail from './components/OrderDetail'
import OrderToast from './components/OrderToast'
import PaymentModal, { type PaymentTarget } from './components/PaymentModal'
import { PayBar } from './components/PayStatus'
import { orderDue } from './accounting'
import { useTerm } from './useTerm'
import { usePublisherData } from './PublisherDataContext'
import { isPublisherRole } from './permissions'
import { NEXT_ACTION_LABEL, NEXT_SHORT_LABEL, NEXT_STATUS, ORDER_STAGES, STATUS_LABEL, formatSum, isTerminal, orderCopies, orderTotal } from './orderStatus'
import { STATUS_ICON, STATUS_TONE } from './stages'
import type { Order, OrderStatus, OrderStatusFilter } from './types'

const idOf = (order: Order) => order.id ?? Number(order.number.match(/(\d+)$/)?.[1])

function matches(order: Order, needle: string) {
	return !needle || order.number.toLowerCase().includes(needle) || order.studentName.toLowerCase().includes(needle) || order.branch.toLowerCase().includes(needle) || order.lines.some(line => line.title.toLowerCase().includes(needle))
}

export default function OrdersPage() {
	const { orders, now, changeOrderStatus } = usePublisherData()
	const byPublisher = isPublisherRole()
	const [tab, setTab] = useState<OrderStatusFilter>('all')
	const [query, setQuery] = useState('')
	const [selected, setSelected] = useState<string | null>(null)
	const [term] = useTerm()
	const [payTarget, setPayTarget] = useState<PaymentTarget | null>(null)
	const [toast, setToast] = useState<{ message: string; undo: () => void } | null>(null)
	const timer = useRef<number | null>(null)

	const stopTimer = useCallback(() => {
		if (timer.current !== null) window.clearTimeout(timer.current)
		timer.current = null
	}, [])
	useEffect(() => stopTimer, [stopTimer])

	const counts = useMemo(() => {
		const base = { all: orders.length, new: 0, preparing: 0, ready: 0, delivering: 0, delivered: 0 } as Record<OrderStatusFilter, number>
		for (const order of orders) base[order.status] += 1
		return base
	}, [orders])

	const needle = query.trim().toLowerCase()
	const sorted = useMemo(() => orders.filter(order => (tab === 'all' || order.status === tab) && matches(order, needle)).sort((x, y) => new Date(y.createdAt).getTime() - new Date(x.createdAt).getTime()), [orders, tab, needle])

	const advance = useCallback(async (number: string, to?: OrderStatus) => {
		const current = orders.find(order => order.number === number)
		if (!current || isTerminal(current.status)) return
		const from = current.status
		const next = to ?? NEXT_STATUS[from]
		if (!(await changeOrderStatus(number, next))) return
		stopTimer()
		setToast({ message: `${number} — ${STATUS_LABEL[next]}`, undo: () => { void changeOrderStatus(number, from); stopTimer(); setToast(null) } })
		timer.current = window.setTimeout(() => { setToast(null); timer.current = null }, 7000)
	}, [orders, changeOrderStatus, stopTimer])

	const selectedOrder = orders.find(order => order.number === selected) ?? null
	const totalCopies = sorted.reduce((sum, order) => sum + orderCopies(order), 0)
	const totalValue = sorted.reduce((sum, order) => sum + orderTotal(order), 0)

	return <div className="bf-view">
		<PageHead icon={ClipboardList} title="Buyurtmalar" sub={counts.new > 0 ? `${counts.new} ta yangi buyurtma tayyorlashni kutmoqda` : undefined} />

		<LineTabs value={tab} onChange={setTab} tabs={[
			{ key: 'all' as OrderStatusFilter, label: 'Barchasi', icon: Layers, count: counts.all },
			...ORDER_STAGES.map(status => ({ key: status as OrderStatusFilter, label: STATUS_LABEL[status], icon: STATUS_ICON[status], count: counts[status] })),
		]} />

		<div className="bf-toolbar">
			<label className="bf-search"><Search size={13} /><input type="search" placeholder="Buyurtma, o‘quvchi yoki kitob" value={query} onChange={event => setQuery(event.target.value)} aria-label="Qidirish" /></label>
		</div>

		<div className="bf-table-wrap">
			<table className="bf-data-table is-dense">
				<thead><tr>
					<th>Buyurtma</th><th>Holat</th><th>Kitoblar</th><th>To‘lov</th>
					<th className="bf-col-act"><span className="bf-sr">Amallar</span></th>
				</tr></thead>
				<tbody>{sorted.map(order => {
					const done = isTerminal(order.status)
					const [first, ...rest] = order.lines
					return <tr key={order.number} className="pp-row" onClick={() => setSelected(order.number)}>
						<td><span className="bf-id">{order.number}</span><small className="pp-sub">{order.studentName} · {order.branch}</small></td>
						<td><Status tone={STATUS_TONE[order.status]} icon={STATUS_ICON[order.status]}>{STATUS_LABEL[order.status]}</Status></td>
						<td className="bf-cell-books" title={order.lines.map(line => `${line.title} × ${line.quantity}`).join(', ')}>{first?.title}{rest.length > 0 && <span className="bf-tag">+{rest.length}</span>}</td>
						<td><PayBar order={order} now={now} term={term} /></td>
						<td className="bf-col-act" onClick={event => event.stopPropagation()}><div className="bf-row-actions">
							{isTerminal(order.status) ? <span className="pp-done"><Check size={13} /> Yetkazildi</span> : order.status === 'delivering' && byPublisher ? <span className="pp-wait" title="Yetkazilganini markaz qabul qilganda o‘zi tasdiqlaydi"><Clock size={13} /> Markaz qabulini kutmoqda</span> : <button type="button" className="bf-btn is-dark is-quiet" onClick={() => void advance(order.number)}><span title={NEXT_ACTION_LABEL[order.status]}>{NEXT_SHORT_LABEL[order.status]}</span> <ArrowRight size={12} /></button>}
							<RowMenu items={[
								{ label: 'Batafsil', icon: Eye, onClick: () => setSelected(order.number) },
								...(orderDue(order) > 0 && !byPublisher ? [{ label: 'To‘lov kiritish', icon: Plus, onClick: () => setPayTarget({ branch: order.branch, orderId: idOf(order) }) }] : []),
								...(done ? [] : [{ label: 'Bosqichni qaytarish', icon: Undo2, disabled: order.status === 'new', onClick: () => { const index = ORDER_STAGES.indexOf(order.status); void changeOrderStatus(order.number, ORDER_STAGES[Math.max(0, index - 1)]) } }]),
							]} />
						</div></td>
					</tr>
				})}</tbody>
			</table>
			{sorted.length === 0 && <div className="bf-empty">{orders.length === 0 ? 'Hali buyurtma tushmagan.' : 'Qidiruv yoki holat bo‘yicha buyurtma topilmadi.'}</div>}
		</div>
		<footer className="bf-tablefoot"><span>{sorted.length} ta buyurtma</span><span>{totalCopies} nusxa · {formatSum(totalValue)} so‘m</span></footer>

		{selectedOrder && <OrderDetail order={selectedOrder} now={now} term={term} onClose={() => setSelected(null)} canPay={!byPublisher} canConfirm={!byPublisher} onAdvance={number => void advance(number)} onPay={() => setPayTarget({ branch: selectedOrder.branch, orderId: idOf(selectedOrder) })} />}
		{payTarget && <PaymentModal target={payTarget} branches={[...new Set(orders.map(order => order.branch))].sort()} onClose={() => setPayTarget(null)} />}
		{toast && <OrderToast message={toast.message} onUndo={toast.undo} onDismiss={() => { stopTimer(); setToast(null) }} />}
	</div>
}
