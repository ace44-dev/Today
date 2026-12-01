import OrderDrawer from './components/OrderDrawer'
import OrdersSummary from './components/OrdersSummary'
import OrdersTable from './components/OrdersTable'
import OrdersToolbar from './components/OrdersToolbar'
import StageFilter from './components/StageFilter'
import StatusToast from './components/StatusToast'
import { useOrders } from './useOrders'
import type { Order } from './types'
import './publisher.css'

export default function OrdersPage() {
	const {
		orders,
		allOrders,
		counts,
		totals,
		statusFilter,
		query,
		sort,
		selectedOrder,
		toast,
		setStatusFilter,
		setQuery,
		setSort,
		openOrder,
		closeOrder,
		advance,
		dismissToast,
		resetFilters,
	} = useOrders()

	return (
		<div className="flex flex-col gap-5">
			<div className="flex flex-wrap items-baseline justify-between gap-2">
				<h1 className="text-[20px] font-semibold tracking-tight text-ink">
					Buyurtmalar
				</h1>
				<p className="text-[12px] text-ink/45 tabular-nums">
					{counts.all} ta buyurtma · {formatBranchCountLine(allOrders)}
				</p>
			</div>

			<OrdersSummary
				newCount={counts.new}
				copies={totals.copies}
				value={totals.value}
			/>

			<StageFilter
				value={statusFilter}
				counts={counts}
				onChange={setStatusFilter}
			/>

			<OrdersToolbar
				query={query}
				sort={sort}
				onQueryChange={setQuery}
				onSortChange={setSort}
			/>

			<OrdersTable
				orders={orders}
				selectedNumber={selectedOrder?.number ?? null}
				now={new Date()}
				onSelect={openOrder}
				onAdvance={advance}
				onResetFilters={resetFilters}
			/>

			{selectedOrder && (
				<OrderDrawer
					order={selectedOrder}
					now={new Date()}
					onClose={closeOrder}
					onAdvance={advance}
				/>
			)}

			{toast && (
				<StatusToast
					message={toast.message}
					onUndo={toast.undo}
					onDismiss={dismissToast}
				/>
			)}
		</div>
	)
}

function formatBranchCountLine(orders: Order[]): string {
	const branches = new Set(orders.map(order => order.branch))
	return `${branches.size} filial`
}
