import { Check, FileText, Package, Printer, Truck, type LucideIcon } from 'lucide-react'

import type { StepDef, StepState } from '../bookflow/trackSteps'
import { ORDER_STAGES, STATUS_LABEL, stageIndex } from './orderStatus'
import type { OrderStatus } from './types'

export type Tone = 'neutral' | 'info' | 'warn' | 'violet' | 'danger' | 'ok'

export const STATUS_ICON: Record<OrderStatus, LucideIcon> = {
	new: FileText,
	preparing: Printer,
	ready: Package,
	delivering: Truck,
	delivered: Check,
}

export const STATUS_TONE: Record<OrderStatus, Tone> = {
	new: 'neutral',
	preparing: 'warn',
	ready: 'violet',
	delivering: 'info',
	delivered: 'ok',
}

/** Buyurtmaning 5 bosqichi — har biri o'z ikonkasi bilan. */
export const STAGE_DEFS: StepDef[] = ORDER_STAGES.map(status => ({ key: status, label: STATUS_LABEL[status], icon: STATUS_ICON[status] }))

export function stageSteps(status: OrderStatus): StepState[] {
	const index = stageIndex(status)
	if (status === 'delivered') return STAGE_DEFS.map(() => 'done')
	return STAGE_DEFS.map((_, position) => (position < index ? 'done' : position === index ? 'active' : 'todo'))
}
