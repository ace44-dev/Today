import { Link } from 'react-router-dom'
import './journey.css'
import { useEffect, type ReactNode } from 'react'
import { X, type LucideIcon } from 'lucide-react'

import type { Tone } from './format'
import { bookById, formatSum } from './selectors'
import type { BookflowState, CatalogBook } from './types'

export function Pill({ tone = 'neutral', children }: { tone?: Tone; children: ReactNode }) {
	return <span className={`bf-pill is-${tone}`}>{children}</span>
}

export function Money({ value }: { value: number }) {
	return <span className="bf-amount">{formatSum(value)}<small>söm</small></span>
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

	return <div className="bf-modal-layer" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) onClose() }}>
		<section className={`bf-modal${wide ? ' bf-modal-wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
			<header className="bf-modal-head">
				<div><span className="bf-card-kicker">{kicker}</span><h2 className="bf-modal-title">{title}</h2></div>
				<button type="button" className="bf-icon-btn" onClick={onClose} aria-label="Yopiş"><X size={16} /></button>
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
	const books = state.books.filter(book => book.active)
	if (books.length === 0) return <div className="bf-empty">Kitoblar röyxati yuklanmadi. Sahifani yangilang (Ctrl+F5) yoki katalogda kitob borligini tekşiring.</div>
	return <div className="bf-lines bf-lines-scroll">
		{books.map(book => {
			const note = hint?.(book.id)
			const max = maxFor?.(book.id)
			return <label key={book.id} className={`bf-line${Number(values[book.id]) > 0 ? ' is-set' : ''}`}>
				<BookCell state={state} bookId={book.id} extra={`${book.category} · ${formatSum(book.price)} söm`} />
				<span className={`bf-hint${note?.low ? ' is-low' : ''}`}>{note?.text ?? ''}</span>
				<input type="number" min={0} max={max} inputMode="numeric" placeholder="0" value={values[book.id] ?? ''} onChange={event => onChange({ ...values, [book.id]: event.target.value })} aria-label={`${book.title} soni`} />
			</label>
		})}
	</div>
}

export function EmptyState({ children }: { children: ReactNode }) {
	return <div className="bf-empty">{children}</div>
}

const FLOW = ['Öquvçi', 'Filial', 'Ombor', 'Naşriyot'] as const
const FLOW_TEXT = [
	'Öquvçi kitob puli uçun filialga tölaydi. Filial bu pulni keyin omborga topşiradi.',
	'Filial öquvçilardan yiğgan kitob pulini omborga topşiradi.',
	'Ombor naşriyotdan olgan kitoblari uçun tölaydi.',
] as const

/**
 * Kitob puli qayerdan qayerga o'tishi: Öquvçi → Filial → Ombor → Naşriyot.
 * `step` — shu sahifada yoziladigan o'tish (0: öquvçi→filial, 1: filial→ombor, 2: ombor→naşriyot).
 */
export function MoneyFlow({ step, text }: { step: 0 | 1 | 2; text?: string }) {
	return <div className="bf-flow" role="note">
		<ol className="bf-flow-chain" aria-label="Kitob puli yöli">
			{FLOW.map((name, index) => <li key={name} className={index === step || index === step + 1 ? 'is-on' : undefined}>
				<span>{name}</span>{index < FLOW.length - 1 && <i aria-hidden="true" className={index === step ? 'is-on' : undefined}>→</i>}
			</li>)}
		</ol>
		<p>{text ?? FLOW_TEXT[step]}</p>
	</div>
}

export type JourneyRole = 'branch' | 'warehouse' | 'publisher'

/** Kitobning to'liq yo'li: kim nima qiladi. Har panelda shu ro'yxat, "Siz" qadamlari ajratilgan. */
const JOURNEY: readonly { who: JourneyRole; label: string; text: string }[] = [
	{ who: 'branch', label: 'Filial', text: 'Omborga kitob söraydi' },
	{ who: 'warehouse', label: 'Ombor', text: 'Kitobni filialga jönatadi. Yetmasa naşriyotga buyurtma beradi' },
	{ who: 'publisher', label: 'Naşriyot', text: 'Kitobni çop etib omborga yetkazadi' },
	{ who: 'branch', label: 'Filial', text: 'Kitobni qabul qiladi va öquvçiga beradi, pulini oladi' },
	{ who: 'warehouse', label: 'Ombor', text: 'Filialdan kitob pulini qabul qilib yozadi' },
	{ who: 'warehouse', label: 'Ombor', text: 'Naşriyotga kitob pulini tölaydi' },
]

/**
 * Bosh sahifadagi "Kitob yöli" kartasi: 6 qadam, shu panel bajaradigan qadamlar to'q rangda va (bo'lsa) o'z sahifasiga havola.
 * `links` — qadam raqami (1 dan) bo'yicha sahifa manzili.
 */
export function BookJourney({ role, links = {} }: { role?: JourneyRole; links?: Partial<Record<number, string>> }) {
	return <section className="bf-journey" aria-label="Kitob yöli">
		<h2>Kitob yöli</h2>
		<ol>
			{JOURNEY.map((step, index) => {
				const mine = step.who === role
				const to = mine ? links[index + 1] : undefined
				const body = <><span className="bf-journey-top"><b>{index + 1}</b><em>{step.label}</em>{mine && <i>Siz</i>}</span><span className="bf-journey-text">{step.text}</span></>
				return <li key={index} className={mine ? 'is-mine' : undefined}>{to ? <Link to={to}>{body}</Link> : <div>{body}</div>}</li>
			})}
		</ol>
	</section>
}

export function PageHead({ title, sub, icon: Icon, children }: { title: string; sub?: string; icon?: LucideIcon; children?: ReactNode }) {
	return <header className="bf-head">
		<div>{Icon && <span className="bf-head-icon" aria-hidden="true"><Icon size={24} /></span>}<div><h1>{title}</h1>{sub && <p>{sub}</p>}</div></div>
		{children && <div className="bf-head-actions">{children}</div>}
	</header>
}

export function Kpi({ label, value, unit, icon, foot, hero, danger }: { label: string; value: ReactNode; unit?: string; icon: ReactNode; foot?: ReactNode; hero?: boolean; danger?: boolean }) {
	// Ekran o'quvchi raqam va birlikni bitta ma'no sifatida o'qisin: "Jami qarz: 0 so'm".
	const spoken = typeof value === 'string' || typeof value === 'number' ? `${label}: ${value}${unit ? ` ${unit}` : ''}` : undefined
	return <article className={`bf-kpi bf-kpi${hero ? ' is-hero' : ''}${danger ? ' is-danger' : ''}`} aria-label={spoken}>
		<div className="bf-kpi-top"><span>{label}</span><span className="bf-kpi-icon" aria-hidden="true">{icon}</span></div>
		<strong className="bf-kpi-value">{value}{unit && <small>{unit}</small>}</strong>
		{foot && <footer className="bf-kpi-foot">{foot}</footer>}
	</article>
}

