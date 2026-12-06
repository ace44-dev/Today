import { useMemo } from 'react'
import { Boxes, ChartNoAxesCombined, ClipboardCheck, ClipboardList, LogOut, Printer, ReceiptText, RotateCcw, Store, Warehouse, type LucideIcon } from 'lucide-react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'

import NotificationBell from '../components/NotificationBell'
import { getAdminUser, logoutAdmin } from '../services/auth'
import { BookflowProvider } from './BookflowProvider'
import { useBookflow } from './useBookflow'
import { overdueShipments, requestState } from './selectors'
import { WAREHOUSE } from './types'
import '../publisher/publisher.css'
import './bookflow.css'

export type PortalVariant = 'warehouse' | 'branch'

interface NavItem { label: string; to: string; icon: LucideIcon; end: boolean; badgeKey?: 'requests' | 'receive' | 'print' | 'overdue' }

const NAV: Record<PortalVariant, NavItem[]> = {
	branch: [
		{ label: 'Umumiy ko‘rinish', to: '/', icon: ChartNoAxesCombined, end: true },
		{ label: 'So‘rovlar', to: '/requests', icon: ClipboardList, end: false, badgeKey: 'receive' },
		{ label: 'Mavjud kitoblar', to: '/stock', icon: Boxes, end: false },
		{ label: 'To‘lovlar', to: '/payments', icon: ReceiptText, end: false, badgeKey: 'overdue' },
		{ label: 'Vazifalar', to: '/tasks', icon: ClipboardCheck, end: false },
	],
	warehouse: [
		{ label: 'Umumiy ko‘rinish', to: '/', icon: ChartNoAxesCombined, end: true },
		{ label: 'Filial so‘rovlari', to: '/requests', icon: ClipboardList, end: false, badgeKey: 'requests' },
		{ label: 'Ombor va filiallar', to: '/stock', icon: Boxes, end: false },
		{ label: 'Tipografiya', to: '/print-orders', icon: Printer, end: false, badgeKey: 'print' },
		{ label: 'To‘lovlar', to: '/payments', icon: ReceiptText, end: false, badgeKey: 'overdue' },
		{ label: 'Vazifalar', to: '/tasks', icon: ClipboardCheck, end: false },
	],
}

const COPY: Record<PortalVariant, { brand: string; sub: string; label: string; role: string; note: [string, string]; icon: LucideIcon }> = {
	branch: { brand: 'FILIAL', sub: 'KITOB BUYURTMALARI', label: 'FILIAL KABINETI', role: 'FILIAL XODIMI', note: ['Kitob keldi,', 'hisob aniq.'], icon: Store },
	warehouse: { brand: 'OMBOR', sub: 'KITOB TA’MINOTI', label: 'OMBOR BOSHQARUVI', role: 'OMBOR MUDIRI', note: ['Har bir kitob', 'izi bilan.'], icon: Warehouse },
}

function Frame({ variant }: { variant: PortalVariant }) {
	const navigate = useNavigate()
	const { state, branchId, branchName, canSwitchBranch, setBranchId, now, actions, toast } = useBookflowFrame()
	const copy = COPY[variant]
	const userName = getAdminUser()?.fullName ?? (variant === 'warehouse' ? 'Ombor mudiri' : 'Filial xodimi')
	const initials = userName.trim().split(/\s+/).map(part => part[0]).slice(0, 2).join('').toUpperCase()
	const onOwnHost = window.location.hostname.toLowerCase().startsWith(`${variant}.`)
	const route = (path: string) => (onOwnHost ? path : `/${variant}${path === '/' ? '' : path}`)

	const badges = useMemo(() => {
		const mine = (id: string) => variant === 'warehouse' || id === branchId
		return {
			requests: state.requests.filter(request => requestState(request, state) === 'new' || requestState(request, state) === 'partial').length,
			receive: state.shipments.filter(shipment => mine(shipment.branchId) && !shipment.receivedAt).length,
			print: state.printOrders.filter(order => order.status === 'delivered' && !order.receivedAt).length,
			overdue: overdueShipments(state.shipments, now, variant === 'branch' ? branchId : null).length,
		}
	}, [state, variant, branchId, now])

	function signOut() {
		logoutAdmin()
		navigate('/login', { replace: true })
	}

	return <div className="publisher-app">
		<aside className="pub-spine">
			<a className="pub-brand" href={route('/')}>
				<span className="pub-brand-mark"><copy.icon size={19} strokeWidth={1.7} /></span>
				<span className="pub-brand-copy"><strong>TODAY <i>{copy.brand}</i></strong><small>{copy.sub}</small></span>
			</a>
			<div className="pub-spine-label">ISH JARAYONI</div>
			<nav className="pub-spine-nav" aria-label="Bo‘limlar">
				{NAV[variant].map(({ label, to, icon: Icon, end, badgeKey }) => {
					const count = badgeKey ? badges[badgeKey] : 0
					return <NavLink key={to} to={route(to)} end={end} className={({ isActive }) => `pub-spine-link${isActive ? ' active' : ''}`}>
						<Icon size={17} strokeWidth={1.8} />
						<span>{label}</span>
						{count > 0 && <b className="bf-badge">{count}</b>}
					</NavLink>
				})}
			</nav>
			<div className="pub-spine-foot">
				<div className="pub-spine-note"><span>✳</span><strong>{copy.note[0]}<br />{copy.note[1]}</strong><small>SO‘ROVDAN TO‘LOVGACHA</small></div>
				<div className="pub-spine-profile">
					<span className="pub-avatar">{initials}</span>
					<span className="pub-spine-profile-copy"><strong>{userName}</strong><small>{variant === 'branch' ? branchName.toUpperCase() : copy.role}</small></span>
					<button type="button" className="pub-spine-logout" aria-label="Tizimdan chiqish" onClick={signOut}><LogOut size={16} /></button>
				</div>
			</div>
		</aside>
		<div className="pub-body">
			<header className="pub-topbar">
				<div className="pub-crumbs"><span>{copy.label}</span><i>/</i><strong>{variant === 'branch' ? branchName : 'Markaziy ombor'}</strong></div>
				<div className="pub-account">
					<NotificationBell tasksHref={route('/tasks')} />
					<span className="pub-avatar is-small">{initials}</span>
					<span className="pub-account-copy"><strong>{userName}</strong><small>{copy.role}</small></span>
				</div>
			</header>
			<main className="pub-main">
				<div className="bf-demo-bar" style={{ marginBottom: 18 }}>
					<span className="pub-demo"><i /> Namuna rejim</span>
					<span>Backend ulanmagan: ma’lumot shu brauzerda saqlanadi, ombor va filial oynalari bir-birini ko‘radi.</span>
					{variant === 'branch' && canSwitchBranch && <select value={branchId} onChange={event => setBranchId(event.target.value)} aria-label="Filialni tanlash">{state.branches.map(branch => <option key={branch.id} value={branch.id}>{branch.name}</option>)}</select>}
					<button type="button" className="pub-btn is-ghost is-quiet" onClick={() => { actions.resetDemo(); toast('Namuna ma’lumotlar qayta tiklandi.') }}><RotateCcw size={14} /> Qayta tiklash</button>
				</div>
				<Outlet />
			</main>
		</div>
	</div>
}

function useBookflowFrame() {
	const context = useBookflow()
	const branchName = context.state.branches.find(branch => branch.id === context.branchId)?.name ?? '—'
	return { ...context, branchName, warehouseId: WAREHOUSE }
}

export default function PortalShell({ variant }: { variant: PortalVariant }) {
	return <BookflowProvider><Frame variant={variant} /></BookflowProvider>
}
