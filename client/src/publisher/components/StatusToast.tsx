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
			className="pub-toast fixed bottom-6 left-1/2 z-[60] flex items-center gap-3 rounded-[12px] bg-forest px-4 py-3 text-cream shadow-[0_18px_45px_-20px_rgba(7,39,26,0.85)]"
		>
			<span className="text-[12.5px] font-medium">
				<span className="text-cream/55">Holat yangilandi · </span>
				{message}
			</span>

			<button
				type="button"
				onClick={onUndo}
				className="inline-flex items-center gap-1.5 rounded-md bg-cream/10 px-2 py-1 text-[12px] font-semibold text-lime transition-colors hover:bg-cream/20 focus-visible:ring-3 focus-visible:ring-lime/40 focus-visible:outline-none"
			>
				<Undo2 size={13} aria-hidden="true" />
				Bekor qilish
			</button>

			<button
				type="button"
				onClick={onDismiss}
				aria-label="Bildirishnomani yopish"
				className="grid size-7 place-items-center rounded-md text-cream/50 transition-colors hover:bg-cream/10 hover:text-cream focus-visible:ring-3 focus-visible:ring-lime/40 focus-visible:outline-none"
			>
				<X size={14} aria-hidden="true" />
			</button>
		</div>
	)
}
