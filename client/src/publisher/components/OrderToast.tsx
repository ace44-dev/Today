import { Undo2, X } from 'lucide-react'

/** Bosqich o'zgargach chiqadigan xabar: "Bekor qilish" bilan qaytarish mumkin. */
export default function OrderToast({ message, onUndo, onDismiss }: { message: string; onUndo: () => void; onDismiss: () => void }) {
	return <div className="bf-toast" role="status" aria-live="polite">
		<span>{message}</span>
		<button type="button" className="pp-undo" onClick={onUndo}><Undo2 size={13} /> Bekor qilish</button>
		<button type="button" onClick={onDismiss} aria-label="Yopish"><X size={14} /></button>
	</div>
}
