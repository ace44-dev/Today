import { ArrowRight, Check } from 'lucide-react'

import {
	NEXT_ACTION_LABEL,
	STATUS_LABEL,
	formatOrderDate,
	formatSum,
	isTerminal,
	orderCopies,
	orderTotal,
} from '../orderStatus'
import type { Order } from '../types'
import OrderStatusMark from './OrderStatusMark'

interface OrdersTableProps {
	orders: Order[]
	selectedNumber: string | null
	now: Date
	onSelect: (number: string) => void
	onAdvance: (number: string) => void
	onResetFilters: () => void
}

function BookTitles({ order }: { order: Order }) {
	const [first, ...rest] = order.lines

	return (
		<span className="pub-order-books">
			{first.title}
			{rest.length > 0 && (
				<>
					{' '}
					<small>+{rest.length} kitob</small>
				</>
			)}
		</span>
	)
}

function AdvanceButton({
	order,
	onAdvance,
}: {
	order: Order
	onAdvance: (number: string) => void
}) {
	if (isTerminal(order.status)) {
		return (
			<span className="pub-advance is-done">
				<Check size={12} aria-hidden="true" />
				Yetkazildi
			</span>
		)
	}

	return (
		<button
			type="button"
			onClick={event => {
				event.stopPropagation()
				onAdvance(order.number)
			}}
			className="pub-advance"
		>
			{NEXT_ACTION_LABEL[order.status]}
			<ArrowRight size={12} aria-hidden="true" />
		</button>
	)
}

export default function OrdersTable({
	orders,
	selectedNumber,
	now,
	onSelect,
	onAdvance,
	onResetFilters,
}: OrdersTableProps) {
	if (orders.length === 0) {
		return (
			<div className="pub-orders-card">
				<div className="pub-empty">
					<strong>Buyurtmalar topilmadi</strong>
					<span>Qidiruv yoki holat filtrini o‘zgartirib ko‘ring.</span>
					<button type="button" onClick={onResetFilters} className="pub-btn is-ghost is-quiet">
						Filtrlarni tozalash
					</button>
				</div>
			</div>
		)
	}

	return (
		<div className="pub-orders-card">
			{/* Desktop: jurnal jadvali */}
			<div className="pub-orders-scroll">
				<table className="pub-data-table">
					<caption className="sr-only">
						Nashriyot buyurtmalari: o‘quvchi, kitoblar, nusxa, sana, summa va
						holat
					</caption>
					<thead>
						<tr>
							<th scope="col">Buyurtma</th>
							<th scope="col">Kitoblar</th>
							<th scope="col">Nusxa</th>
							<th scope="col">Sana</th>
							<th scope="col">Summa</th>
							<th scope="col">Holat</th>
							<th scope="col">Amal</th>
						</tr>
					</thead>
					<tbody>
						{orders.map(order => {
							const isSelected = order.number === selectedNumber

							return (
								<tr
									key={order.number}
									tabIndex={0}
									aria-label={`${order.number}, ${order.studentName} buyurtmasi tafsilotlari`}
									onClick={() => onSelect(order.number)}
									onKeyDown={event => {
										if (event.key === 'Enter' || event.key === ' ') {
											event.preventDefault()
											onSelect(order.number)
										}
									}}
									className={[
										isSelected ? 'is-selected' : '',
										isTerminal(order.status) ? 'is-delivered' : '',
									].join(' ')}
								>
									<td>
										<span className="pub-order-no">{order.number}</span>
										<span className="pub-order-name">{order.studentName}</span>
									</td>
									<td><BookTitles order={order} /></td>
									<td className="pub-tabular">{orderCopies(order)}</td>
									<td>{formatOrderDate(order.createdAt, now)}</td>
									<td><span className="pub-amount">{formatSum(orderTotal(order))} <small>so‘m</small></span></td>
									<td><OrderStatusMark status={order.status} /></td>
									<td><AdvanceButton order={order} onAdvance={onAdvance} /></td>
								</tr>
							)
						})}
					</tbody>
				</table>
			</div>

			{/* Mobil: har bir buyurtma — alohida varaq */}
			<ul className="pub-mobile-orders">
				{orders.map(order => {
					const isSelected = order.number === selectedNumber

					return (
						<li key={order.number}>
							<div
								role="button"
								tabIndex={0}
								aria-label={`${order.number}, ${order.studentName} buyurtmasi tafsilotlari`}
								onClick={() => onSelect(order.number)}
								onKeyDown={event => {
									if (event.key === 'Enter' || event.key === ' ') {
										event.preventDefault()
										onSelect(order.number)
									}
								}}
								className={`pub-mobile-order${isSelected ? ' is-selected' : ''}`}
							>
								<div className="pub-mobile-order-top">
									<div className="pub-mobile-order-meta">
										<span className="pub-order-no">{order.number}</span>
										<b>{order.studentName}</b>
										<small>{order.branch} · {formatOrderDate(order.createdAt, now)}</small>
									</div>
									<span className="pub-amount">{formatSum(orderTotal(order))} <small>so‘m</small></span>
								</div>

								<div className="pub-mobile-order-bottom">
									<span>
										<span className="pub-order-books">{order.lines[0].title}{order.lines.length > 1 ? ` +${order.lines.length - 1} kitob` : ''}</span>
										<small className="pub-mono">{orderCopies(order)} nusxa · {STATUS_LABEL[order.status]}</small>
									</span>
									<AdvanceButton order={order} onAdvance={onAdvance} />
								</div>
							</div>
						</li>
					)
				})}
			</ul>
			<p className="pub-table-foot">{orders.length} ta buyurtma ko‘rsatilmoqda</p>
		</div>
	)
}
