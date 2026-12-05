import { BookOpen, ChartNoAxesCombined, ClipboardList, LogOut, Printer, ReceiptText } from 'lucide-react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'

import NotificationBell from '../../components/NotificationBell'
import { moduleUrl } from '../../services/subdomains'
import { getAdminUser, logoutAdmin } from '../../services/auth'
import { PublisherDataProvider, usePublisherData } from '../PublisherDataContext'
import '../publisher.css'

const NAV_ITEMS = [
	{ label: 'Umumiy ko‘rinish', to: '/', icon: ChartNoAxesCombined, end: true },
	{ label: 'Buyurtmalar', to: '/orders', icon: ClipboardList, end: false },
	{ label: 'Kitoblar', to: '/books', icon: BookOpen, end: false },
	{ label: 'Hisob-kitob', to: '/accounts', icon: ReceiptText, end: false },
	{ label: 'Hisobotlar', to: '/reports', icon: ChartNoAxesCombined, end: false },
] as const

function PublisherFrame({ preview }: { preview: boolean }) {
	const navigate = useNavigate()
	const { loading, error, reload } = usePublisherData()
	const userName = getAdminUser()?.fullName ?? 'Nashriyot operatori'
	const initials = userName.trim().split(/\s+/).map(part => part[0]).slice(0, 2).join('').toUpperCase()
	const isPublisherSubdomain = window.location.hostname.toLowerCase().startsWith('publisher.')
	const route = (path: string) => preview || isPublisherSubdomain ? path : `/publisher${path === '/' ? '' : path}`

	function handleSignOut() {
		logoutAdmin()
		navigate('/login', { replace: true })
	}

	return <div className="publisher-app">
		<aside className="pub-spine">
			<a className="pub-brand" href={route('/')}>
				<span className="pub-brand-mark"><Printer size={19} strokeWidth={1.7} /></span>
				<span className="pub-brand-copy"><strong>TODAY <i>PRESS</i></strong><small>NASHRIYOT TIZIMI</small></span>
			</a>
			<div className="pub-spine-label">ISH JARAYONI</div>
			<nav className="pub-spine-nav" aria-label="Nashriyot bo‘limlari">
				{NAV_ITEMS.map(({ label, to, icon: Icon, end }) => <NavLink key={to} to={route(to)} end={end} className={({ isActive }) => `pub-spine-link${isActive ? ' active' : ''}`}>
					<Icon size={17} strokeWidth={1.8} />
					<span>{label}</span>
				</NavLink>)}
			</nav>
			<div className="pub-spine-foot">
				<div className="pub-spine-note"><span>✳</span><strong>Sifatli nashr,<br />aniq hisob.</strong><small>BUYURTMADAN YETKAZISHGACHA</small></div>
				<div className="pub-spine-profile">
					<span className="pub-avatar">{initials}</span>
					<span className="pub-spine-profile-copy"><strong>{userName}</strong><small>NASHRIYOT XODIMI</small></span>
					<button type="button" className="pub-spine-logout" aria-label="Tizimdan chiqish" onClick={handleSignOut}><LogOut size={16} /></button>
				</div>
			</div>
		</aside>
		<div className="pub-body">
			<header className="pub-topbar">
				<div className="pub-crumbs"><span>NASHRIYOT</span><i>/</i><strong>Today Press</strong></div>
				<div className="pub-account">
					<NotificationBell tasksHref={moduleUrl('admin', '/tasks')} />
					<span className="pub-avatar is-small">{initials}</span>
					<span className="pub-account-copy"><strong>{userName}</strong><small>NASHRIYOT OPERATORI</small></span>
				</div>
			</header>
			<main className="pub-main">
				{error && <div className="pub-notice" role="alert">
					<p><strong>Xatolik</strong> · {error}</p>
					<button type="button" className="pub-btn is-ghost" onClick={() => void reload()}>Qayta urinish</button>
				</div>}
				{loading ? <div className="pub-empty">Ma’lumotlar yuklanmoqda…</div> : <Outlet context={{ today: new Date() }} />}
			</main>
		</div>
	</div>
}

export default function PublisherShell({ preview = false }: { preview?: boolean }) {
	return <PublisherDataProvider mode={preview ? 'mock' : 'api'}><PublisherFrame preview={preview} /></PublisherDataProvider>
}
