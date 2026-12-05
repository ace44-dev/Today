import { useEffect, type ReactNode } from 'react'
import { X } from 'lucide-react'

import type { Tone } from './format'
import { bookById, formatSum } from './selectors'
import type { BookflowState, CatalogBook } from './types'

export function Pill({ tone = 'neutral', children }: { tone?: Tone; children: ReactNode }) {
	return <span className={`bf-pill is-${tone}`}>{children}</span>
}

export function Money({ value }: { value: number }) {
	return <span className="bf-amount">{formatSum(value)}<small>so‘m</small></span>
}

export function BookCover({ book }: { book?: CatalogBook }) {
	return <span className="bf-cover" style={{ background: book?.coverColor ?? '#9aa79b' }} aria-hidden="true">{book?.cover.split('\n')[0].slice(0, 8)}</span>
}

export function BookCell({ state, bookId, extra }: { state: BookflowState; bookId: string; extra?: ReactNode }) {
	const book = bookById(state, bookId)
	return <span className="bf-book"><BookCover book={book} /><span><strong>{book?.title ?? 'Noma’lum kitob'}</strong><small>{extra ?? book?.category}</small></span></span>
}

export function Modal({ kicker, title, onClose, wide, children }: { kicker: string; title: string; onClose: () => void; wide?: boolean; children: ReactNode }) {
	useEffect(() => {
		const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose() }
		window.addEventListener('keydown', onKey)
		return () => window.removeEventListener('keydown', onKey)
	}, [onClose])

	return <div className="pub-modal-layer" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) onClose() }}>
		<section className={`pub-modal${wide ? ' bf-modal-wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
			<header className="pub-modal-head">
				<div><span className="pub-card-kicker">{kicker}</span><h2 className="pub-modal-title">{title}</h2></div>
				<button type="button" className="pub-icon-btn" onClick={onClose} aria-label="Yopish"><X size={16} /></button>
			</header>
			{children}
		</section>
	</div>
}

/** Kitob tanlash va soni: `hint` har bir kitob uchun yordamchi matn (masalan, "omborda 15 ta"). */
export function LinesEditor({ state, values, onChange, hint, maxFor }: {
	state: BookflowState
	values: Record<string, string>
	onChange: (next: Record<string, string>) => void
	hint?: (bookId: string) => { text: string; low?: boolean } | null
	maxFor?: (bookId: string) => number | undefined
}) {
	return <div className="bf-lines bf-lines-scroll">
		{state.books.map(book => {
			const note = hint?.(book.id)
			const max = maxFor?.(book.id)
			return <label key={book.id} className={`bf-line${Number(values[book.id]) > 0 ? ' is-set' : ''}`}>
				<BookCell state={state} bookId={book.id} extra={`${book.category} · ${formatSum(book.price)} so‘m`} />
				<span className={`bf-hint${note?.low ? ' is-low' : ''}`}>{note?.text ?? ''}</span>
				<input type="number" min={0} max={max} inputMode="numeric" placeholder="0" value={values[book.id] ?? ''} onChange={event => onChange({ ...values, [book.id]: event.target.value })} aria-label={`${book.title} soni`} />
			</label>
		})}
	</div>
}

export function EmptyState({ children }: { children: ReactNode }) {
	return <div className="pub-empty">{children}</div>
}

export function PageHead({ title, sub, children }: { title: string; sub?: string; children?: ReactNode }) {
	return <header className="bf-head">
		<div><h1>{title}</h1>{sub && <p>{sub}</p>}</div>
		{children && <div className="bf-head-actions">{children}</div>}
	</header>
}

export function Kpi({ label, value, unit, icon, foot, hero, danger }: { label: string; value: ReactNode; unit?: string; icon: ReactNode; foot?: ReactNode; hero?: boolean; danger?: boolean }) {
	return <article className={`pub-kpi bf-kpi${hero ? ' is-hero' : ''}${danger ? ' is-danger' : ''}`}>
		<div className="pub-kpi-top"><span>{label}</span><span className="pub-kpi-icon">{icon}</span></div>
		<strong className="pub-kpi-value">{value}{unit && <small>{unit}</small>}</strong>
		{foot && <footer className="pub-kpi-foot">{foot}</footer>}
	</article>
}

