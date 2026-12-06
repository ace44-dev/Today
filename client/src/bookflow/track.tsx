import type { LucideIcon } from 'lucide-react'

import { REQUEST_STATE_LABEL } from './selectors'
import type { RequestState } from './types'
import { REQUEST_ICON, REQUEST_STATUS_TONE, TRACK_STEPS, type PrintMeta, type StepDef, type StepState } from './trackSteps'

/** Bosqichma-bosqich jarayon chiziqchasi: bosqich o'z ikonkasi bilan. */
export function Track({ defs, steps, compact }: { defs: StepDef[]; steps: StepState[]; compact?: boolean }) {
	return <ol className={`bf-track${compact ? ' is-compact' : ''}`} aria-label="Jarayon bosqichlari">
		{defs.map((step, index) => {
			const Icon = step.icon
			const current = steps[index]
			return <li key={step.key} className={`bf-track-step is-${current}`} title={`${step.label}${current === 'active' ? ' (jarayonda)' : current === 'todo' ? ' (kutilmoqda)' : ''}`}>
				<span className="bf-track-node"><Icon size={13} strokeWidth={2.2} /></span>
			</li>
		})}
	</ol>
}

export function RequestTrack({ steps }: { steps: StepState[] }) {
	return <Track defs={TRACK_STEPS} steps={steps} />
}

export function Status({ tone, icon: Icon, children }: { tone: PrintMeta['tone']; icon: LucideIcon; children: string }) {
	return <span className={`bf-status is-${tone}`}><i className={`bf-sicon is-${tone}`}><Icon size={10} strokeWidth={3} /></i>{children}</span>
}

export function StatusPill({ status }: { status: RequestState }) {
	return <Status tone={REQUEST_STATUS_TONE[status]} icon={REQUEST_ICON[status]}>{REQUEST_STATE_LABEL[status]}</Status>
}
