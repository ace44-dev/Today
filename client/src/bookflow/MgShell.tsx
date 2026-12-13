import { useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import { CalendarRange, LogOut, PanelLeftClose, PanelLeftOpen, type LucideIcon } from 'lucide-react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'

import AvatarFace from '../components/AvatarFace'
import NotificationBell from '../components/NotificationBell'
import { getAdminUser, logoutAdmin } from '../services/auth'
import '../admin/manager-shell.css'
import '../admin/manager-glass.css'
import './bookflow.css'
import { ConfirmHost } from './confirm'
import { useUzbekValidation } from './uzValidation'

export interface MgNavItem {
	label: string
	/** Tayyor yo'l (host/prefiks hisobga olingan). */
	to: string
	icon: LucideIcon
	end: boolean
	section: string
	/** Ikonka rangi. */
	tone: string
	badge?: number
}

interface MgShellProps {
	brandIcon: LucideIcon
	/** Logotip ostidagi kichik yozuv, masalan "FILIAL". */
	brand: string
	home: string
	items: MgNavItem[]
	/** Topbar tepasidagi kichik yorliq (filial nomi, "Markaziy ombor"…). */
	topLabel: string
	role: string
	/** Yon paneldagi foydalanuvchi ismi ostidagi matn. */
	userSub: string
	tasksHref: string
	/** Brauzer tab sarlavhasi oxiri, masalan "Today Filial". */
	titleSuffix: string
	fallbackUser: string
	/** Sahifa tepasida chiqadigan banner (yuklanish/xato). */
	banner?: ReactNode
	children: ReactNode
	/** Eski sahifalar (`bookflow.css`) uchun qo'shimcha klass: `is-branch` kabi. */
	variantClass?: string
}

const COLLAPSE_KEY = 'mg-collapsed'
const MONTHS = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr']
const todayLabel = () => {
	const d = new Date()
	return `${d.getDate()} ${MONTHS[d.getMonth()]}, ${d.getFullYear()}`
}

/** Filial, ombor va nashriyot portallari uchun umumiy qobiq: menejer/superadmin panelidagi asosiy `mg-` (glass) dizayni. */
export default function MgShell({ brandIcon: BrandIcon, brand, home, items, topLabel, role, userSub, tasksHref, titleSuffix, fallbackUser, banner, children, variantClass = '' }: MgShellProps) {
	const navigate = useNavigate()
	const { pathname } = useLocation()
	useUzbekValidation()
	const [collapsed, setCollapsed] = useState(() => { try { return localStorage.getItem(COLLAPSE_KEY) === '1' } catch { return false } })
	const userName = getAdminUser()?.fullName ?? fallbackUser
	const sections = Array.from(new Set(items.map(item => item.section)))
	const current = items.find(item => (item.end ? pathname === item.to : pathname.startsWith(item.to)))

	useEffect(() => {
		document.title = `${current?.label ?? 'Bosh sahifa'} — ${titleSuffix}`
	}, [current, titleSuffix])

	function signOut() {
		logoutAdmin(true)
		navigate('/login', { replace: true })
	}

	return <div className={`mg-app mg-t-glass bf-mg ${variantClass}${collapsed ? ' is-collapsed' : ''}`}>
		<aside className="mg-sidebar">
			<Link to={home} className="mg-brand" title="Today Ta’lim">
				<span className="mg-brand-mark"><BrandIcon size={22} /></span>
				<span><b>Today Ta’lim</b><small>{brand}</small></span>
			</Link>
			<nav className="mg-nav" aria-label="Asosiy menyu">
				{sections.map(section => <div key={section} className="mg-nav-group">
					<div className="mg-nav-title">{section}</div>
					{items.filter(item => item.section === section).map(({ label, to, icon: Icon, end, badge = 0, tone }) => <NavLink key={to} to={to} end={end} title={label} style={{ '--ic': tone } as CSSProperties} className={({ isActive }) => `mg-nav-link${isActive ? ' is-active' : ''}`}>
						<Icon size={20} />
						<span>{label}</span>
						{badge > 0 && <em className="bf-mg-badge" aria-label={`${badge} ta`}>{badge}</em>}
					</NavLink>)}
				</div>)}
			</nav>
			<div className="mg-side-foot">
				<div className="mg-user">
					<div className="mg-avatar"><AvatarFace fallback={userName.charAt(0).toUpperCase()} /></div>
					<div><b>{userName}</b><small>{userSub}</small></div>
					<button type="button" title="Chiqish" aria-label="Chiqish" className="mg-user-exit" onClick={signOut}><LogOut size={18} /></button>
				</div>
			</div>
		</aside>
		<main className="mg-main">
			<header className="mg-topbar">
				<div className="mg-topbar-left">
					<button
						type="button"
						className="mg-collapse"
						aria-label={collapsed ? 'Yon menyuni ochish' : 'Yon menyuni yopish'}
						aria-expanded={!collapsed}
						title={collapsed ? 'Yon menyuni ochish' : 'Yon menyuni yopish'}
						onClick={() => setCollapsed(value => { try { localStorage.setItem(COLLAPSE_KEY, value ? '0' : '1') } catch { /* private mode */ } return !value })}
					>
						{collapsed ? <PanelLeftOpen size={20} /> : <PanelLeftClose size={20} />}
					</button>
					<div>
						<span className="mg-topbar-label">{topLabel}</span>
						<h1>{current?.label ?? 'Umumiy ko‘rinish'}</h1>
					</div>
				</div>
				<div className="mg-topbar-right">
					<span className="mg-date"><CalendarRange size={16} />{todayLabel()}</span>
					<NotificationBell tasksHref={tasksHref} />
					<span className="mg-role"><i />{role}</span>
				</div>
			</header>
			<section className="mg-content bf-theme">
				{banner}
				{children}
				<ConfirmHost />
			</section>
		</main>
	</div>
}
