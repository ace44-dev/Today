import { useSyncExternalStore } from 'react'

import { closeConfirm, currentConfirm, subscribeConfirm } from './confirmStore'
import { Modal } from './ui'

/** Qobiqda bir marta ulanadi. */
export function ConfirmHost() {
	const ask = useSyncExternalStore(subscribeConfirm, currentConfirm)
	if (!ask) return null
	return <Modal kicker="TASDIQLASH" title={ask.title} onClose={() => closeConfirm(false)}>
		<p className="bf-confirm-text">{ask.message}</p>
		<footer className="bf-modal-foot">
			<button type="button" className="bf-btn is-ghost" onClick={() => closeConfirm(false)}>Yo‘q</button>
			<button type="button" className={`bf-btn${ask.danger ? ' is-danger' : ''}`} autoFocus onClick={() => closeConfirm(true)}>{ask.confirmLabel}</button>
		</footer>
	</Modal>
}
