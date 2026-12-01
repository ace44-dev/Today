import { useState } from 'react'
import { Bell, BookOpen, ChartNoAxesCombined, ChevronDown, CircleHelp, ClipboardList, LogOut, PackageOpen, Printer, ReceiptText, Search, Settings2, Sparkles } from 'lucide-react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'

import { getAdminUser, logoutAdmin } from '../../services/auth'
import { PublisherDataProvider, usePublisherData } from '../PublisherDataContext'
import { formatCalendarDate } from '../orderStatus'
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
	const { orders } = usePublisherData()
	const [notificationsOpen, setNotificationsOpen] = useState(false)
	const userName = getAdminUser()?.fullName ?? 'Nashriyot xodimi'
	const newOrders = orders.filter(order => order.status === 'new')
	const isPublisherSubdomain = window.location.hostname.toLowerCase().startsWith('publisher.')
	const route = (path: string) => preview || isPublisherSubdomain ? path : `/publisher${path === '/' ? '' : path}`

	function handleSignOut() {
		logoutAdmin()
		navigate('/login', { replace: true })
	}

	return (
		<div className="publisher-app">
			<aside className="pub-sidebar">
				<a className="pub-brand" href={route('/')}>
					<span className="pub-brand-mark"><Printer size={21} strokeWidth={1.8} /></span>
					<span><strong>TODAY <i>PRESS</i></strong><small>NASHRIYOT TIZIMI</small></span>
				</a>

				<div className="pub-workspace"><span className="pub-workspace-icon"><PackageOpen size={16} /></span><span><small>ISH JOYI</small><strong>Markaziy nashriyot</strong></span><ChevronDown size={14} /></div>

				<div className="pub-nav-caption">ISH JARAYONI</div>
				<nav className="pub-nav" aria-label="Nashriyot bo‘limlari">
					{NAV_ITEMS.map(({ label, to, icon: Icon, end }) => (
						<NavLink key={to} to={route(to)} end={end} className={({ isActive }) => `pub-nav-link${isActive ? ' active' : ''}`}>
							<Icon size={17} strokeWidth={1.8} /><span>{label}</span>{to === '/orders' && newOrders.length > 0 && <i>{newOrders.length}</i>}
						</NavLink>
					))}
				</nav>

				<div className="pub-sidebar-spacer" />
				<div className="pub-print-note"><span><Sparkles size={16} /></span><strong>Qog‘ozdagi sifat.</strong><p>Buyurtmadan yetkazishgacha — bir joyda.</p></div>
				<div className="pub-side-bottom">
					<button type="button" className="pub-quiet-link"><Settings2 size={16} /> Sozlamalar</button>
					<button type="button" className="pub-quiet-link"><CircleHelp size={16} /> Yordam markazi</button>
				</div>
			</aside>

			<div className="pub-main-column">
				<header className="pub-topbar">
					<div className="pub-breadcrumb"><span>NASHRIYOT</span><b>/</b><strong>Today Press</strong></div>
					<div className="pub-top-actions">
						<label className="pub-global-search"><Search size={15} /><input placeholder="Buyurtma yoki kitob izlash" aria-label="Panel bo‘ylab izlash" /><kbd>⌘ K</kbd></label>
						<div className="pub-notification-wrap">
							<button type="button" className={`pub-icon-button${notificationsOpen ? ' pressed' : ''}`} aria-label="Bildirishnomalar" aria-expanded={notificationsOpen} onClick={() => setNotificationsOpen(value => !value)}><Bell size={17} />{newOrders.length > 0 && <i />}</button>
							{notificationsOpen && <div className="pub-notification-popover"><div className="pub-popover-head"><span>YANGILAR</span><strong>{newOrders.length} ta bildirishnoma</strong></div>{newOrders.length ? newOrders.slice(0, 4).map(order => <button key={order.number} className="pub-notification-item" onClick={() => { setNotificationsOpen(false); navigate(route('/orders')) }}><span className="pub-notification-dot" /><span><strong>{order.studentName}</strong><small>{order.number} · yangi buyurtma</small></span><b>›</b></button>) : <p className="pub-notification-empty">Yangi buyurtmalar yo‘q.</p>}</div>}
						</div>
						<span className="pub-header-divider" />
						<div className="pub-user"><span className="pub-user-avatar">{userName.trim().split(/\s+/).map(part => part[0]).slice(0, 2).join('').toUpperCase()}</span><span className="pub-user-copy"><strong>{userName}</strong><small>Nashriyot xodimi</small></span><ChevronDown size={14} /></div>
						<button type="button" className="pub-logout" onClick={handleSignOut} aria-label="Tizimdan chiqish"><LogOut size={16} /></button>
					</div>
				</header>

				<main className="pub-main">
					<div className="pub-mobile-heading"><a className="pub-brand" href={route('/')}><span className="pub-brand-mark"><Printer size={19} /></span><span><strong>TODAY <i>PRESS</i></strong><small>NASHRIYOT TIZIMI</small></span></a><button type="button" className="pub-icon-button" onClick={() => setNotificationsOpen(value => !value)} aria-label="Bildirishnomalar"><Bell size={18} />{newOrders.length > 0 && <i />}</button></div>
					<Outlet context={{ today: new Date() }} />
					<footer className="pub-footer"><span>Today Press · Nashriyot amaliyotlari</span><span>{formatCalendarDate(new Date())}</span></footer>
				</main>
			</div>
		</div>
	)
}

export default function PublisherShell({ preview = false }: { preview?: boolean }) {
	return <PublisherDataProvider><PublisherFrame preview={preview} /></PublisherDataProvider>
}
