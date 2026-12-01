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
		<div role="group" aria-label="Holat bo‘yicha filtr" className="pub-tabs">
			{FILTERS.map(filter => {
				const isActive = filter === value

				return (
					<button
						key={filter}
						type="button"
						aria-pressed={isActive}
						onClick={() => onChange(filter)}
						className={`pub-tab${isActive ? ' is-active' : ''}`}
					>
						{STATUS_FILTER_LABEL[filter]}
						<i>{counts[filter]}</i>
					</button>
				)
			})}
		</div>
	)
}
