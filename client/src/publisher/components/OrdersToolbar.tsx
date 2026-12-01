import { ChevronDown, Search } from 'lucide-react'

import { SORT_LABEL } from '../orderStatus'
import type { SortKey } from '../types'

interface OrdersToolbarProps {
	query: string
	sort: SortKey
	onQueryChange: (value: string) => void
	onSortChange: (value: SortKey) => void
}

const SORT_OPTIONS: readonly SortKey[] = ['newest', 'oldest', 'amount']

export default function OrdersToolbar({
	query,
	sort,
	onQueryChange,
	onSortChange,
}: OrdersToolbarProps) {
	return (
		<div className="flex flex-wrap items-center gap-2.5">
			<div className="relative min-w-[220px] flex-1">
				<Search
					size={15}
					aria-hidden="true"
					className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink/35"
				/>
				<label htmlFor="orders-search" className="sr-only">
					Buyurtma, o‘quvchi yoki kitob bo‘yicha qidirish
				</label>
				<input
					id="orders-search"
					type="search"
					value={query}
					onChange={event => onQueryChange(event.target.value)}
					placeholder="Buyurtma, o‘quvchi yoki kitob"
					className="h-10 w-full rounded-[10px] border border-line bg-cream pr-3 pl-9 text-[13px] text-ink placeholder:text-ink/35 focus:border-moss focus:ring-4 focus:ring-moss/10 focus:outline-none"
				/>
			</div>

			<div className="relative">
				<label htmlFor="orders-sort" className="sr-only">
					Tartiblash
				</label>
				<select
					id="orders-sort"
					value={sort}
					onChange={event => onSortChange(event.target.value as SortKey)}
					className="h-10 appearance-none rounded-[10px] border border-line bg-cream pr-9 pl-3 text-[13px] font-medium text-ink focus:border-moss focus:ring-4 focus:ring-moss/10 focus:outline-none"
				>
					{SORT_OPTIONS.map(option => (
						<option key={option} value={option}>
							{SORT_LABEL[option]}
						</option>
					))}
				</select>
				<ChevronDown
					size={15}
					aria-hidden="true"
					className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-ink/40"
				/>
			</div>
		</div>
	)
}
