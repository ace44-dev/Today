export interface Ask { title: string; message: string; confirmLabel: string; danger: boolean; resolve: (ok: boolean) => void }

let current: Ask | null = null
const listeners = new Set<() => void>()
const emit = () => listeners.forEach(listener => listener())

export const subscribeConfirm = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } }
export const currentConfirm = () => current

/** `window.confirm` o'rniga: panel dizaynidagi tasdiqlash oynasi. `true` — tasdiqlandi. */
export function confirmAction(options: { message: string; title?: string; confirmLabel?: string; danger?: boolean }): Promise<boolean> {
	return new Promise(resolve => {
		current?.resolve(false)
		current = { title: options.title ?? 'Tasdiqlang', message: options.message, confirmLabel: options.confirmLabel ?? 'Ha, tasdiqlayman', danger: options.danger ?? false, resolve }
		emit()
	})
}

export function closeConfirm(ok: boolean) {
	const ask = current
	current = null
	emit()
	ask?.resolve(ok)
}
