import type { ReactNode } from 'react'
import AvatarFace from '../components/AvatarFace'
import { ChevronLeft, ChevronRight, LogOut, type LucideIcon } from 'lucide-react'
import { NavLink } from 'react-router-dom'

export interface SpineItem { label: string; to: string; icon: LucideIcon; end: boolean; badge?: number }

/** Yig'iladigan yon panel: filial, ombor va tipografiya portallari uchun umumiy. */
export default function Spine({ collapsed, onToggle, brandIcon: BrandIcon, brand, accent, sub, home, items, userName, role, bell, onSignOut, label = 'ISH JARAYONI' }: {
	collapsed: boolean
	onToggle: () => void
	brandIcon: LucideIcon
	brand: string
	accent: string
	sub: string
	home: string
	items: SpineItem[]
	userName: string
	role: string
	bell?: ReactNode
	onSignOut: () => void
	label?: string
}) {
	const initials = userName.trim().split(/\s+/).map(part => part[0]).slice(0, 2).join('').toUpperCase()

	return <aside className="bf-spine">
		<button type="button" className="bf-spine-toggle" onClick={onToggle} aria-label={collapsed ? 'Panelni ochish' : 'Panelni yopish'} title={collapsed ? 'Ochish' : 'Yopish'}>{collapsed ? <ChevronRight size={14} strokeWidth={2.4} /> : <ChevronLeft size={14} strokeWidth={2.4} />}</button>
		<a className="bf-brand" href={home}>
			<span className="bf-brand-mark"><BrandIcon size={19} strokeWidth={1.9} /></span>
			<span className="bf-brand-copy"><strong>{brand} <i>{accent}</i></strong><small>{sub}</small></span>
		</a>
		<div className="bf-spine-label">{label}</div>
		<nav className="bf-spine-nav" aria-label="Bo‘limlar">
			{items.map(({ label: text, to, icon: Icon, end, badge }) => <NavLink key={to} to={to} end={end} title={collapsed ? text : undefined} className={({ isActive }) => `bf-spine-link${isActive ? ' active' : ''}`}>
				<Icon size={19} strokeWidth={1.9} />
				<span>{text}</span>
				{badge !== undefined && badge > 0 && <b className="bf-badge">{badge}</b>}
			</NavLink>)}
		</nav>
		<div className="bf-spine-foot">
			{bell}
			<div className="bf-spine-profile">
				<span className="bf-avatar"><AvatarFace fallback={initials} /></span>
				<span className="bf-spine-profile-copy"><strong>{userName}</strong><small>{role}</small></span>
				<button type="button" className="bf-spine-logout" aria-label="Tizimdan chiqish" onClick={onSignOut}><LogOut size={17} /></button>
			</div>
		</div>
	</aside>
}
