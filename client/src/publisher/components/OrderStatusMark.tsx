import { Check } from 'lucide-react'

import { ORDER_STAGES, STATUS_LABEL, stageIndex } from '../orderStatus'
import type { OrderStatus } from '../types'

interface OrderStatusMarkProps {
	status: OrderStatus
}

/**
 * Holat "pill" emas: bosqich nomi + 5 bo'lakli belgi.
 * Belgining to'lishi buyurtma qayerda turganini bir qarashda ko'rsatadi.
 */
export default function OrderStatusMark({ status }: OrderStatusMarkProps) {
	const index = stageIndex(status)
	const delivered = status === 'delivered'

	return (
		<span className={`pub-status${delivered ? ' is-delivered' : ''}`}>
			<span className="pub-status-ticks" aria-hidden="true">
				{ORDER_STAGES.map((stage, stagePosition) => (
					<i
						key={stage}
						className={
							stagePosition <= index
								? stagePosition === index && !delivered
									? 'is-current'
									: 'is-filled'
								: ''
						}
					/>
				))}
			</span>
			<span>{STATUS_LABEL[status]}</span>
			{delivered && <Check size={12} aria-hidden="true" />}
		</span>
	)
}
