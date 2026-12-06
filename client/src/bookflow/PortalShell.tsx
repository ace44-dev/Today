import { useMemo, useState } from 'react'
import { Boxes, ChartNoAxesCombined, ChevronLeft, ChevronRight, ClipboardCheck, ClipboardList, LogOut, Printer, ReceiptText, Store, Warehouse, type LucideIcon } from 'lucide-react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'

import NotificationBell from '../components/NotificationBell'
import { getAdminUser, logoutAdmin } from '../services/auth'
import { BookflowProvider } from './BookflowProvider'
import { useBookflow } from './useBookflow'
import { overdueShipments, requestState } from './selectors'
import { WAREHOUSE } from './types'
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
	const [collapsed, setCollapsed] = useState(() => localStorage.getItem('bf_spine_collapsed') === '1')
	function toggle() {
		setCollapsed(value => {
			localStorage.setItem('bf_spine_collapsed', value ? '0' : '1')
			return !value
		})
	}
	const { state, branchId, branchName, now } = useBookflowFrame()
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

	return <div className={`bf-app${collapsed ? ' is-collapsed' : ''}`}>
		<aside className="bf-spine">
			<button type="button" className="bf-spine-toggle" onClick={toggle} aria-label={collapsed ? 'Panelni ochish' : 'Panelni yopish'} title={collapsed ? 'Ochish' : 'Yopish'}>{collapsed ? <ChevronRight size={14} strokeWidth={2.4} /> : <ChevronLeft size={14} strokeWidth={2.4} />}</button>
			<a className="bf-brand" href={route('/')}>
				<span className="bf-brand-mark"><copy.icon size={19} strokeWidth={1.9} /></span>
				<span className="bf-brand-copy"><strong>TODAY <i>{copy.brand}</i></strong><small>{variant === 'branch' ? branchName : copy.sub}</small></span>
			</a>
			<div className="bf-spine-label">ISH JARAYONI</div>
			<nav className="bf-spine-nav" aria-label="Bo‘limlar">
				{NAV[variant].map(({ label, to, icon: Icon, end, badgeKey }) => {
					const count = badgeKey ? badges[badgeKey] : 0
					return <NavLink key={to} to={route(to)} end={end} title={collapsed ? label : undefined} className={({ isActive }) => `bf-spine-link${isActive ? ' active' : ''}`}>
						<Icon size={19} strokeWidth={1.9} />
						<span>{label}</span>
						{count > 0 && <b className="bf-badge">{count}</b>}
					</NavLink>
				})}
			</nav>
			<div className="bf-spine-foot">
				<div className="bf-spine-bell"><NotificationBell tasksHref={route('/tasks')} /></div>
				<div className="bf-spine-profile">
					<span className="bf-avatar">{initials}</span>
					<span className="bf-spine-profile-copy"><strong>{userName}</strong><small>{copy.role}</small></span>
					<button type="button" className="bf-spine-logout" aria-label="Tizimdan chiqish" onClick={signOut}><LogOut size={17} /></button>
				</div>
			</div>
		</aside>
		<div className="bf-body">
			<main className="bf-main">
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
