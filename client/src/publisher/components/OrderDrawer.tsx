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
		<div className="fixed inset-0 z-50 flex justify-end">
			<button
				type="button"
				aria-label="Tafsilotlar oynasini yopish"
				onClick={onClose}
				className="absolute inset-0 cursor-default bg-ink/25"
				tabIndex={-1}
			/>

			<aside
				role="dialog"
				aria-modal="true"
				aria-labelledby="order-drawer-title"
				className="pub-drawer pub-scroll relative z-10 flex h-full w-[464px] max-w-full flex-col overflow-y-auto border-l border-line bg-cream shadow-[-24px_0_60px_-40px_rgba(7,39,26,0.55)]"
			>
				<header className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
					<div className="min-w-0">
						<h2
							id="order-drawer-title"
							className="text-[11px] font-bold tracking-[0.09em] text-ink/45 tabular-nums"
						>
							{order.number}
						</h2>
						<p className="mt-1 truncate text-[17px] font-semibold text-ink">
							{order.studentName}
						</p>
						<p className="mt-1 text-[12px] text-ink/55">
							{order.branch} filiali · {formatOrderDate(order.createdAt, now)}
						</p>
						<a
							href={`tel:${order.phone.replace(/\s/g, '')}`}
							className="mt-1 inline-block text-[12px] text-forest underline decoration-line underline-offset-2 hover:decoration-moss"
						>
							{order.phone}
						</a>
					</div>

					<button
						ref={closeButtonRef}
						type="button"
						onClick={onClose}
						aria-label="Yopish"
						className="grid size-8 shrink-0 place-items-center rounded-lg text-ink/50 transition-colors hover:bg-mint hover:text-ink focus-visible:ring-3 focus-visible:ring-moss/30 focus-visible:outline-none"
					>
						<X size={17} aria-hidden="true" />
					</button>
				</header>

				<div className="px-5 py-4">
					<div className="flex items-baseline justify-between">
						<span className="text-[11px] font-bold tracking-[0.09em] text-ink/40 uppercase">
							Bosqich
						</span>
						<span className="text-[12.5px] font-semibold text-ink">
							{index + 1} / {ORDER_STAGES.length}
						</span>
					</div>

					<div className="mt-2 flex gap-1" aria-hidden="true">
						{ORDER_STAGES.map((stage, stagePosition) => (
							<span
								key={stage}
								className={[
									'h-1.5 flex-1 rounded-full',
									stagePosition <= index
										? delivered
											? 'bg-moss'
											: 'bg-forest'
										: 'bg-line',
								].join(' ')}
							/>
						))}
					</div>

					<p className="mt-2 text-[13px] font-semibold text-forest">
						{STATUS_LABEL[order.status]}
						<span className="sr-only">
							, {ORDER_STAGES.length} bosqichdan {index + 1}-bosqich
						</span>
					</p>
				</div>

				<div className="border-t border-line px-5 py-4">
					<h3 className="text-[11px] font-bold tracking-[0.09em] text-ink/40 uppercase">
						Kitoblar
					</h3>

					<table className="mt-2 w-full border-collapse text-left">
						<caption className="sr-only">
							{order.number} buyurtmasidagi kitoblar ro‘yxati
						</caption>
						<thead>
							<tr className="text-[10.5px] font-bold tracking-[0.06em] text-ink/35 uppercase">
								<th scope="col" className="pb-1.5 font-bold">
									Nomi
								</th>
								<th scope="col" className="pb-1.5 text-right font-bold">
									Nusxa
								</th>
								<th scope="col" className="pb-1.5 text-right font-bold">
									Summa
								</th>
							</tr>
						</thead>
						<tbody>
							{order.lines.map(line => (
								<tr key={line.bookId} className="border-t border-line/70">
									<td className="py-2 pr-3 text-[12.5px] text-ink">
										{line.title}
										<span className="mt-0.5 block text-[11px] text-ink/45 tabular-nums">
											{formatSum(line.unitPrice)} so‘m × {line.quantity}
										</span>
									</td>
									<td className="py-2 text-right align-top text-[12.5px] text-ink/70 tabular-nums">
										{line.quantity}
									</td>
									<td className="py-2 text-right align-top text-[12.5px] font-semibold text-ink tabular-nums">
										{formatSum(line.unitPrice * line.quantity)}
									</td>
								</tr>
							))}
						</tbody>
					</table>

					<div className="mt-3 flex items-center justify-between border-t border-line pt-3">
						<span className="text-[12px] text-ink/55 tabular-nums">
							Jami nusxa: <strong className="text-ink">{copies}</strong>
						</span>
						<span className="text-[15px] font-semibold text-forest tabular-nums">
							{formatSum(total)}
							<span className="ml-1 text-[11px] font-medium text-ink/45">
								so‘m
							</span>
						</span>
					</div>
				</div>

				{order.note && (
					<div className="border-t border-line px-5 py-4">
						<h3 className="text-[11px] font-bold tracking-[0.09em] text-ink/40 uppercase">
							Izoh
						</h3>
						<p className="mt-1.5 text-[12.5px] leading-6 text-ink/70">
							{order.note}
						</p>
					</div>
				)}

				<div className="sticky bottom-0 mt-auto flex gap-2 border-t border-line bg-cream px-5 py-4">
					{nextActionLabel === null ? (
						<p className="flex flex-1 items-center gap-2 text-[12.5px] font-medium text-ink/55">
							<Check size={15} aria-hidden="true" className="text-moss" />
							Buyurtma yetkazib berilgan
						</p>
					) : (
						<button
							type="button"
							onClick={() => onAdvance(order.number)}
							className="flex flex-1 items-center justify-center gap-2 rounded-[10px] bg-moss px-4 py-2.5 text-[12.5px] font-semibold text-cream transition-colors hover:bg-forest focus-visible:ring-3 focus-visible:ring-moss/40 focus-visible:outline-none"
						>
							{nextActionLabel}
							<ArrowRight size={14} aria-hidden="true" />
						</button>
					)}

					<button
						type="button"
						onClick={onClose}
						className="rounded-[10px] border border-line px-4 py-2.5 text-[12.5px] font-semibold text-ink/70 transition-colors hover:bg-mint focus-visible:ring-3 focus-visible:ring-moss/30 focus-visible:outline-none"
					>
						Yopish
					</button>
				</div>
			</aside>
		</div>
	)
}
