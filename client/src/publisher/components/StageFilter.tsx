import { ORDER_STAGES, STATUS_FILTER_LABEL } from '../orderStatus'
import type { OrderStatusFilter } from '../types'

interface StageFilterProps {
	value: OrderStatusFilter
	counts: Record<OrderStatusFilter, number>
	onChange: (value: OrderStatusFilter) => void
}

const FILTERS: readonly OrderStatusFilter[] = ['all', ...ORDER_STAGES]

export default function StageFilter({
	value,
	counts,
	onChange,
}: StageFilterProps) {
	return (
		<div
			role="group"
			aria-label="Holat bo‘yicha filtr"
			className="pub-scroll flex gap-1 overflow-x-auto pb-0.5"
		>
			{FILTERS.map(filter => {
				const isActive = filter === value

				return (
					<button
						key={filter}
						type="button"
						aria-pressed={isActive}
						onClick={() => onChange(filter)}
						className={[
							'flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-[12.5px] font-semibold whitespace-nowrap transition-colors',
							'focus-visible:ring-3 focus-visible:ring-moss/30 focus-visible:outline-none',
							isActive
								? 'bg-forest text-cream'
								: 'text-ink/55 hover:bg-mint/60 hover:text-ink',
						].join(' ')}
					>
						{STATUS_FILTER_LABEL[filter]}
						<span
							className={[
								'text-[11px] tabular-nums',
								isActive ? 'text-cream/60' : 'text-ink/35',
							].join(' ')}
						>
							{counts[filter]}
						</span>
					</button>
				)
			})}
		</div>
	)
}
