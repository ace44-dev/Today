import OrderDrawer from './components/OrderDrawer'
import OrdersSummary from './components/OrdersSummary'
import OrdersTable from './components/OrdersTable'
import OrdersToolbar from './components/OrdersToolbar'
import StageFilter from './components/StageFilter'
import StatusToast from './components/StatusToast'
import { useOrders } from './useOrders'
import './publisher.css'

export default function OrdersPage() {
	const {
		orders,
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
		<div className="pub-view">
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
