import { Undo2, X } from 'lucide-react'

interface StatusToastProps {
	message: string
	onUndo: () => void
	onDismiss: () => void
}

export default function StatusToast({
	message,
	onUndo,
	onDismiss,
}: StatusToastProps) {
	return (
		<div
			role="status"
			aria-live="polite"
			className="pub-toast"
		>
			<span>
				<small>Holat yangilandi ·</small>
				{message}
			</span>

			<button type="button" onClick={onUndo} className="is-undo">
				<Undo2 size={13} aria-hidden="true" />
				Bekor qilish
			</button>

			<button
				type="button"
				onClick={onDismiss}
				aria-label="Bildirishnomani yopish"
				className="is-dismiss"
			>
				<X size={14} aria-hidden="true" />
			</button>
		</div>
	)
}
