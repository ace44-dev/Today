import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronDown, MoreHorizontal, type LucideIcon } from 'lucide-react'

import { useFloatingMenu, type SortState } from './hooks'

export interface MultiOption { value: string; label: string; count?: number; icon?: LucideIcon; tone?: string }

/** Belgilanadigan ro'yxatli menyu (holat filtri, ustunlar). */
export function MultiSelect({ icon: Icon, label, options, selected, onChange, dark }: {
	icon?: LucideIcon
	label: string
	options: MultiOption[]
	selected: string[]
	onChange: (next: string[]) => void
	dark?: boolean
}) {
	const { open, ref, menuRef, place, toggle, host } = useFloatingMenu(options.length * 36 + 60, 240)
	const all = selected.length === options.length
	return <div className="bf-pop" ref={ref}>
		<button type="button" className={`bf-ctl${dark ? ' is-dark' : ''}`} aria-haspopup="true" aria-expanded={open} onClick={toggle}>
			{Icon && <Icon size={13} />}{label}<ChevronDown size={13} />
		</button>
		{open && host && createPortal(<div className="bf-menu is-fixed" role="group" aria-label={label} style={place} ref={menuRef}>
			{options.map(option => {
				const OptionIcon = option.icon
				return <label key={option.value} className="bf-menu-item">
					<input type="checkbox" checked={selected.includes(option.value)} onChange={() => onChange(selected.includes(option.value) ? selected.filter(item => item !== option.value) : [...selected, option.value])} />
					{OptionIcon && <i className={`bf-sicon is-${option.tone ?? 'neutral'}`}><OptionIcon size={11} strokeWidth={3} /></i>}
					<span>{option.label}</span>
					{option.count !== undefined && <b>{option.count}</b>}
				</label>
			})}
			<div className="bf-menu-foot">
				<button type="button" onClick={() => onChange(options.map(option => option.value))} disabled={all}>Hammasi</button>
				<button type="button" onClick={() => onChange([])} disabled={selected.length === 0}>Tozalash</button>
			</div>
		</div>, host)}
	</div>
}

export interface RowMenuItem { label: string; icon?: LucideIcon; onClick: () => void; danger?: boolean; disabled?: boolean }

/** Qator oxiridagi "⋯" menyusi. Jadval ichida kesilmasligi uchun `fixed` joylashadi. */
export function RowMenu({ items, label = 'Amallar' }: { items: RowMenuItem[]; label?: string }) {
	const { open, setOpen, ref, menuRef, place, toggle, host } = useFloatingMenu(items.length * 36 + 8, 180)
	return <div className="bf-pop" ref={ref}>
		<button type="button" className="bf-icon-btn" aria-label={label} aria-haspopup="true" aria-expanded={open} onClick={toggle}><MoreHorizontal size={16} /></button>
		{open && host && createPortal(<div className="bf-menu is-narrow is-fixed" role="menu" style={place} ref={menuRef}>
			{items.map(item => {
				const Icon = item.icon
				return <button key={item.label} type="button" role="menuitem" disabled={item.disabled} className={`bf-menu-action${item.danger ? ' is-danger' : ''}`} onClick={() => { setOpen(false); item.onClick() }}>{Icon && <Icon size={13} />}{item.label}</button>
			})}
		</div>, host)}
	</div>
}

/** Saralanadigan ustun sarlavhasi. */
export function SortTh({ label, id, sort, onSort, className }: { label: ReactNode; id: string; sort: SortState | null; onSort: (key: string) => void; className?: string }) {
	const active = sort?.key === id
	const Icon = !active ? ArrowUpDown : sort.dir === 'asc' ? ArrowUp : ArrowDown
	return <th className={className} aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
		<button type="button" className={`bf-sort${active ? ' is-active' : ''}`} onClick={() => onSort(id)}>{label}<Icon size={11} /></button>
	</th>
}

/** Tablar: matn, ixtiyoriy nishon va son. */
export function LineTabs<T extends string>({ tabs, value, onChange }: { tabs: { key: T; label: string; count: number; icon?: LucideIcon }[]; value: T; onChange: (key: T) => void }) {
	return <div className="bf-tabs is-line" role="tablist">
		{tabs.map(({ key, label, count, icon: Icon }) => <button key={key} type="button" role="tab" aria-selected={value === key} className={`bf-tab${value === key ? ' is-active' : ''}`} onClick={() => onChange(key)}>{Icon && <Icon size={13} />}{label}<b>{count}</b></button>)}
	</div>
}

/** Oddiy tanlagich (davr, filial): nishon va chevron bilan. */
export function SelectCtl({ icon: Icon, value, onChange, options, label, dark }: {
	icon?: LucideIcon
	value: string
	onChange: (value: string) => void
	options: { value: string; label: string }[]
	label: string
	dark?: boolean
}) {
	return <label className={`bf-ctl${dark ? ' is-dark' : ''}`}>
		{Icon && <Icon size={13} />}
		<select value={value} onChange={event => onChange(event.target.value)} aria-label={label}>{options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}</select>
		<ChevronDown size={13} />
	</label>
}
