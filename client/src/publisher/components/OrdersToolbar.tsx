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
		<div className="pub-toolbar">
			<div className="pub-search">
				<Search size={15} aria-hidden="true" />
				<label htmlFor="orders-search" className="sr-only">
					Buyurtma, o‘quvchi yoki kitob bo‘yicha qidirish
				</label>
				<input
					id="orders-search"
					type="search"
					value={query}
					onChange={event => onQueryChange(event.target.value)}
					placeholder="Buyurtma, o‘quvchi yoki kitob"
				/>
			</div>

			<div className="pub-select">
				<label htmlFor="orders-sort" className="sr-only">
					Tartiblash
				</label>
				<select
					id="orders-sort"
					value={sort}
					onChange={event => onSortChange(event.target.value as SortKey)}
				>
					{SORT_OPTIONS.map(option => (
						<option key={option} value={option}>
							{SORT_LABEL[option]}
						</option>
					))}
				</select>
				<ChevronDown size={15} aria-hidden="true" />
			</div>
		</div>
	)
}
