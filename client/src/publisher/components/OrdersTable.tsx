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

const ROW_BASE =
	'cursor-pointer border-t border-line/70 transition-colors hover:bg-mint/40 focus-visible:bg-mint/50 focus-visible:outline-none'

function BookTitles({ order }: { order: Order }) {
	const [first, ...rest] = order.lines

	return (
		<span className="block">
			<span className="block truncate text-[13px] text-ink/80">
				{first.title}
			</span>
			{rest.length > 0 && (
				<span className="block text-[11.5px] text-ink/45">
					+{rest.length} kitob
				</span>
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
			<span className="inline-flex items-center gap-1.5 text-[12px] text-ink/40">
				<Check size={13} aria-hidden="true" />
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
			className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-cream px-2.5 py-1.5 text-[12px] font-semibold whitespace-nowrap text-forest transition-colors hover:border-moss hover:bg-mint focus-visible:ring-3 focus-visible:ring-moss/30 focus-visible:outline-none"
		>
			{NEXT_ACTION_LABEL[order.status]}
			<ArrowRight size={13} aria-hidden="true" />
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
			<div className="flex flex-col items-center justify-center rounded-[14px] border border-line bg-cream px-6 py-16 text-center">
				<p className="text-[14px] font-semibold text-ink">
					Buyurtmalar topilmadi
				</p>
				<p className="mt-1 text-[12.5px] text-ink/50">
					Qidiruv yoki holat filtrini o‘zgartirib ko‘ring.
				</p>
				<button
					type="button"
					onClick={onResetFilters}
					className="mt-4 rounded-lg border border-line px-3 py-2 text-[12.5px] font-semibold text-forest transition-colors hover:border-moss hover:bg-mint focus-visible:ring-3 focus-visible:ring-moss/30 focus-visible:outline-none"
				>
					Filtrlarni tozalash
				</button>
			</div>
		)
	}

	return (
		<>
			{/* Desktop: zich jadval */}
			<div className="hidden overflow-hidden rounded-[14px] border border-line bg-cream lg:block">
				<table className="w-full border-collapse text-left">
					<caption className="sr-only">
						Nashriyot buyurtmalari: o‘quvchi, kitoblar, nusxa, sana, summa va
						holat
					</caption>
					<thead>
						<tr className="text-[10.5px] font-bold tracking-[0.09em] text-ink/40 uppercase">
							<th scope="col" className="px-4 py-3 font-bold">
								Buyurtma
							</th>
							<th scope="col" className="px-4 py-3 font-bold">
								Kitoblar
							</th>
							<th scope="col" className="px-4 py-3 font-bold">
								Nusxa
							</th>
							<th scope="col" className="hidden px-4 py-3 font-bold xl:table-cell">
								Sana
							</th>
							<th scope="col" className="px-4 py-3 text-right font-bold">
								Summa
							</th>
							<th scope="col" className="px-4 py-3 font-bold">
								Holat
							</th>
							<th scope="col" className="px-4 py-3 font-bold">
								Amal
							</th>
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
										ROW_BASE,
										isSelected ? 'bg-mint/60' : '',
										isTerminal(order.status) ? 'text-ink/70' : '',
									].join(' ')}
								>
									<td className="px-4 py-3">
										<span className="block text-[11px] tabular-nums text-ink/40">
											{order.number}
										</span>
										<span className="mt-0.5 block text-[13.5px] font-semibold text-ink">
											{order.studentName}
										</span>
									</td>
									<td className="max-w-[280px] px-4 py-3">
										<BookTitles order={order} />
									</td>
									<td className="px-4 py-3 text-[13px] tabular-nums text-ink/70">
										{orderCopies(order)}
									</td>
									<td className="hidden px-4 py-3 text-[12.5px] whitespace-nowrap text-ink/55 xl:table-cell">
										{formatOrderDate(order.createdAt, now)}
									</td>
									<td className="px-4 py-3 text-right text-[13px] font-semibold whitespace-nowrap text-ink tabular-nums">
										{formatSum(orderTotal(order))}
										<span className="ml-1 text-[10.5px] font-medium text-ink/40">
											so‘m
										</span>
									</td>
									<td className="px-4 py-3">
										<OrderStatusMark status={order.status} />
									</td>
									<td className="px-4 py-3">
										<AdvanceButton order={order} onAdvance={onAdvance} />
									</td>
								</tr>
							)
						})}
					</tbody>
				</table>
				<p className="border-t border-line px-4 py-3 text-[11.5px] text-ink/40">
					{orders.length} ta buyurtma ko‘rsatilmoqda
				</p>
			</div>

			{/* Mobil: har bir buyurtma — bitta satr bloki */}
			<ul className="flex flex-col gap-2 lg:hidden">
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
								className={[
									'rounded-[12px] border p-4 transition-colors',
									'focus-visible:ring-3 focus-visible:ring-moss/30 focus-visible:outline-none',
									isSelected
										? 'border-moss/50 bg-mint/50'
										: 'border-line bg-cream',
								].join(' ')}
							>
								<div className="flex items-start justify-between gap-3">
									<div className="min-w-0">
										<span className="block text-[11px] tabular-nums text-ink/40">
											{order.number}
										</span>
										<span className="block text-[14px] font-semibold text-ink">
											{order.studentName}
										</span>
										<span className="mt-1 block text-[12px] text-ink/55">
											{order.branch} · {formatOrderDate(order.createdAt, now)}
										</span>
									</div>
									<span className="text-right text-[13px] font-semibold whitespace-nowrap text-ink tabular-nums">
										{formatSum(orderTotal(order))}
										<span className="ml-1 text-[10px] font-medium text-ink/40">
											so‘m
										</span>
									</span>
								</div>

								<div className="mt-3 flex items-center justify-between gap-3 border-t border-line/70 pt-3">
									<div className="min-w-0">
										<BookTitles order={order} />
										<span className="mt-1 block text-[11.5px] text-ink/45">
											{orderCopies(order)} nusxa · {STATUS_LABEL[order.status]}
										</span>
									</div>
									<AdvanceButton order={order} onAdvance={onAdvance} />
								</div>
							</div>
						</li>
					)
				})}
				<li className="px-1 pt-1 text-[11.5px] text-ink/40">
					{orders.length} ta buyurtma ko‘rsatilmoqda
				</li>
			</ul>
		</>
	)
}
