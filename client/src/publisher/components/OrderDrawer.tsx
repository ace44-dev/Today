import { useEffect, useRef } from 'react'
import { ArrowRight, Check, X } from 'lucide-react'

import {
	NEXT_ACTION_LABEL,
	ORDER_STAGES,
	STATUS_LABEL,
	formatOrderDate,
	formatSum,
	isTerminal,
	orderCopies,
	orderTotal,
	stageIndex,
} from '../orderStatus'
import type { Order } from '../types'

interface OrderDrawerProps {
	order: Order
	now: Date
	onClose: () => void
	onAdvance: (number: string) => void
}

export default function OrderDrawer({
	order,
	now,
	onClose,
	onAdvance,
}: OrderDrawerProps) {
	const closeButtonRef = useRef<HTMLButtonElement>(null)
	const total = orderTotal(order)
	const copies = orderCopies(order)
	const delivered = isTerminal(order.status)
	const nextActionLabel = isTerminal(order.status)
		? null
		: NEXT_ACTION_LABEL[order.status]
	const index = stageIndex(order.status)

	useEffect(() => {
		closeButtonRef.current?.focus()
	}, [])

	useEffect(() => {
		const previousOverflow = document.body.style.overflow
		document.body.style.overflow = 'hidden'

		const handleKeyDown = (event: KeyboardEvent) => {
			if (event.key === 'Escape') onClose()
		}

		window.addEventListener('keydown', handleKeyDown)

		return () => {
			document.body.style.overflow = previousOverflow
			window.removeEventListener('keydown', handleKeyDown)
		}
	}, [onClose])

	return (
		<div className="pub-drawer-layer">
			<button
				type="button"
				aria-label="Tafsilotlar oynasini yopish"
				onClick={onClose}
				className="pub-drawer-scrim"
				tabIndex={-1}
			/>

			<aside
				role="dialog"
				aria-modal="true"
				aria-labelledby="order-drawer-title"
				className="pub-drawer"
			>
				<header className="pub-drawer-head">
					<div className="pub-drawer-head-top">
						<span className="pub-drawer-no">{order.number}</span>
						<button
							ref={closeButtonRef}
							type="button"
							onClick={onClose}
							aria-label="Yopish"
							className="pub-icon-btn"
						>
							<X size={16} aria-hidden="true" />
						</button>
					</div>
					<h2 id="order-drawer-title" className="pub-drawer-title">{order.studentName}</h2>
					<p className="pub-drawer-meta">{order.branch} filiali · {formatOrderDate(order.createdAt, now)}</p>
					{order.phone && <a href={`tel:${order.phone.replace(/\s/g, '')}`} className="pub-drawer-phone">{order.phone}</a>}
				</header>

				<section className="pub-drawer-block">
					<div className="pub-drawer-block-head">
						<span>Bosqich</span>
						<b>{index + 1} / {ORDER_STAGES.length}</b>
					</div>

					<div className="pub-progress" aria-hidden="true">
						{ORDER_STAGES.map((stage, position) => (
							<span
								key={stage}
								className={
									position < index || (position === index && delivered)
										? 'is-done'
										: position === index
											? 'is-current'
											: ''
								}
							>
								{String(position + 1).padStart(2, '0')}
							</span>
						))}
					</div>

					<div className="pub-drawer-status">
						<strong>{STATUS_LABEL[order.status]}</strong>
					</div>
				</section>

				<section className="pub-drawer-block">
					<div className="pub-drawer-block-head">
						<span>Kitoblar</span>
					</div>

					<table className="pub-invoice">
						<caption className="sr-only">
							{order.number} buyurtmasidagi kitoblar ro‘yxati
						</caption>
						<thead>
							<tr>
								<th scope="col">Nomi</th>
								<th scope="col">Nusxa</th>
								<th scope="col">Summa</th>
							</tr>
						</thead>
						<tbody>
							{order.lines.map(line => (
								<tr key={line.bookId}>
									<td>
										{line.title}
										<small>{formatSum(line.unitPrice)} so‘m × {line.quantity}</small>
									</td>
									<td className="pub-tabular">{line.quantity}</td>
									<td className="pub-tabular">{formatSum(line.unitPrice * line.quantity)}</td>
								</tr>
							))}
						</tbody>
					</table>

					<div className="pub-invoice-total">
						<span>Jami nusxa: {copies}</span>
						<strong>{formatSum(total)} <small>so‘m</small></strong>
					</div>
				</section>

				{order.note && (
					<section className="pub-drawer-block">
						<div className="pub-drawer-block-head">
							<span>Izoh</span>
						</div>
						<p className="pub-note-line">{order.note}</p>
					</section>
				)}

				<div className="pub-drawer-foot">
					{nextActionLabel === null ? (
						<p className="pub-drawer-done">
							<Check size={15} aria-hidden="true" />
							Buyurtma yetkazib berilgan
						</p>
					) : (
						<button type="button" onClick={() => onAdvance(order.number)} className="pub-btn">
							{nextActionLabel}
							<ArrowRight size={14} aria-hidden="true" />
						</button>
					)}

					<button type="button" onClick={onClose} className="pub-btn is-ghost">
						Yopish
					</button>
				</div>
			</aside>
		</div>
	)
}
