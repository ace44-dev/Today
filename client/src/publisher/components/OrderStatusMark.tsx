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
		<span className="flex items-center gap-2">
			<span className="flex items-end gap-[3px]" aria-hidden="true">
				{ORDER_STAGES.map((stage, stagePosition) => (
					<span
						key={stage}
						className={[
							'h-2.5 w-[3px] rounded-full',
							stagePosition <= index
								? delivered
									? 'bg-moss'
									: 'bg-forest'
								: 'bg-line',
						].join(' ')}
					/>
				))}
			</span>
			<span
				className={[
					'text-[12.5px]',
					delivered ? 'font-medium text-ink/50' : 'font-semibold text-ink/80',
				].join(' ')}
			>
				{STATUS_LABEL[status]}
			</span>
			{delivered && (
				<Check size={13} aria-hidden="true" className="shrink-0 text-moss" />
			)}
		</span>
	)
}
