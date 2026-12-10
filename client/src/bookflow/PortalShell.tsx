import { useMemo } from 'react'
import { Boxes, ChartNoAxesCombined, ClipboardCheck, ClipboardList, Printer, ReceiptText, Store, Warehouse, type LucideIcon } from 'lucide-react'
import { Outlet, useNavigate } from 'react-router-dom'

import NotificationBell from '../components/NotificationBell'
import { getAdminUser, logoutAdmin } from '../services/auth'
import { useSpineCollapsed } from './hooks'
import Spine from './Spine'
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
	const [collapsed, toggle] = useSpineCollapsed()
	const { state, branchId, branchName, now } = useBookflowFrame()
	const copy = COPY[variant]
	const userName = getAdminUser()?.fullName ?? (variant === 'warehouse' ? 'Ombor mudiri' : 'Filial xodimi')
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
		logoutAdmin(true)
		navigate('/login', { replace: true })
	}

	return <div className={`bf-app${collapsed ? ' is-collapsed' : ''}`}>
		<Spine
			collapsed={collapsed}
			onToggle={toggle}
			brandIcon={copy.icon}
			brand="TODAY"
			accent={copy.brand}
			sub={variant === 'branch' ? branchName : copy.sub}
			home={route('/')}
			items={NAV[variant].map(item => ({ label: item.label, to: route(item.to), icon: item.icon, end: item.end, badge: item.badgeKey ? badges[item.badgeKey] : 0 }))}
			userName={userName}
			role={copy.role}
			bell={<NotificationBell spine tasksHref={route('/tasks')} />}
			onSignOut={signOut}
		/>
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
