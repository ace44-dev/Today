import { useMemo, useSyncExternalStore } from 'react'
import { AlertTriangle, Boxes, ChartNoAxesCombined, ClipboardCheck, ClipboardList, GraduationCap, HandCoins, Loader2, MessageSquarePlus, Landmark, Printer, ReceiptText, Store, Warehouse, type LucideIcon } from 'lucide-react'
import { Outlet } from 'react-router-dom'

import MgShell from './MgShell'
import { BookflowProvider } from './BookflowProvider'
import { useBookflow } from './useBookflow'
import { overdueShipments, requestState } from './selectors'
import { getBookflowError, isBookflowLoaded, refreshBookflow, subscribeBookflow } from './store'

export type PortalVariant = 'warehouse' | 'branch'

interface NavItem { label: string; to: string; icon: LucideIcon; end: boolean; badgeKey?: 'requests' | 'receive' | 'print' | 'overdue'; section?: string; tone?: string }

const NAV: Record<PortalVariant, NavItem[]> = {
	branch: [
		{ label: 'Umumiy köriniş', to: '/', icon: ChartNoAxesCombined, end: true, section: 'ASOSIY', tone: '#7aa2ff' },
		{ label: 'Omborga sörov', to: '/requests', icon: ClipboardList, end: false, badgeKey: 'receive', section: 'KITOB VA PUL', tone: '#ffb454' },
		{ label: 'Mavjud kitoblar', to: '/stock', icon: Boxes, end: false, section: 'KITOB VA PUL', tone: '#4fd1a1' },
		{ label: 'Kitob sotiş', to: '/sales', icon: GraduationCap, end: false, section: 'KITOB VA PUL', tone: '#c79bff' },
		{ label: 'Omborga tölov', to: '/payments', icon: ReceiptText, end: false, badgeKey: 'overdue', section: 'KITOB VA PUL', tone: '#ff8fa3' },
		{ label: 'Vazifalar', to: '/tasks', icon: ClipboardCheck, end: false, section: 'ISH', tone: '#5fd4e6' },
		{ label: 'Murojaatlar', to: '/tickets', icon: MessageSquarePlus, end: false, section: 'ISH', tone: '#9ad27c' },
	],
	warehouse: [
		{ label: 'Umumiy köriniş', to: '/', icon: ChartNoAxesCombined, end: true, section: 'ASOSIY', tone: '#7aa2ff' },
		{ label: 'Filial sörovlari', to: '/requests', icon: ClipboardList, end: false, badgeKey: 'requests', section: 'ASOSIY', tone: '#ffb454' },
		{ label: 'Ombor va filiallar', to: '/stock', icon: Boxes, end: false, section: 'KITOB VA PUL', tone: '#4fd1a1' },
		{ label: 'Naşriyotga buyurtma', to: '/print-orders', icon: Printer, end: false, badgeKey: 'print', section: 'KITOB VA PUL', tone: '#c79bff' },
		{ label: 'Filiallardan tölov', to: '/payments', icon: ReceiptText, end: false, badgeKey: 'overdue', section: 'KITOB VA PUL', tone: '#ff8fa3' },
		{ label: 'Naşriyotga tölov', to: '/supplier', icon: HandCoins, end: false, section: 'KITOB VA PUL', tone: '#f6c85f' },
		{ label: 'Vazifalar', to: '/tasks', icon: ClipboardCheck, end: false, section: 'ISH', tone: '#5fd4e6' },
		{ label: 'Murojaatlar', to: '/tickets', icon: MessageSquarePlus, end: false, section: 'ISH', tone: '#9ad27c' },
		{ label: 'Avans / Qarz', to: '/credit', icon: Landmark, end: false, section: 'ISH', tone: '#f6c85f' },
	],
}

const COPY: Record<PortalVariant, { host: string; brandIcon: LucideIcon; brand: string; fallbackLabel: string; role: string; user: string; title: string }> = {
	branch: { host: 'branch.', brandIcon: Store, brand: 'FILIAL', fallbackLabel: 'Filial kabineti', role: 'Filial xodimi', user: 'Filial xodimi', title: 'Today Filial' },
	warehouse: { host: 'warehouse.', brandIcon: Warehouse, brand: 'OMBOR', fallbackLabel: 'Markaziy ombor', role: 'Ombor mudiri', user: 'Ombor mudiri', title: 'Today Ombor' },
}

/** Ma'lumotni serverdan olib bo'lmaganda sababini ko'rsatadi (aks holda panel jimgina bo'sh qoladi). */
function LoadError() {
	const error = useSyncExternalStore(subscribeBookflow, getBookflowError)
	const loaded = useSyncExternalStore(subscribeBookflow, isBookflowLoaded)
	if (!error) return loaded ? null : <div className="bf-alert is-info" role="status"><Loader2 size={15} className="bf-spin" aria-hidden="true" /><span>Ma‘lumot yuklanmoqda…</span></div>
	return <div className="bf-alert" role="alert">
		<AlertTriangle size={15} />
		<span>Ma‘lumotni yuklab bölmadi. {error}</span>
		<button type="button" className="bf-link" onClick={() => void refreshBookflow()}>Qayta uriniş</button>
	</div>
}

/** Filial va ombor: umumiy `MgShell` (asosiy `mg-` glass dizayni). */
function Frame({ variant }: { variant: PortalVariant }) {
	const { state, branchId, branchName, now } = useBookflowFrame()
	const copy = COPY[variant]
	const onOwnHost = window.location.hostname.toLowerCase().startsWith(copy.host)
	const route = (path: string) => (onOwnHost ? path : `/${variant}${path === '/' ? '' : path}`)

	const badges = useMemo(() => {
		const mine = (id: string) => variant === 'warehouse' || id === branchId
		return {
			requests: state.requests.filter(request => ['new', 'partial'].includes(requestState(request, state))).length,
			receive: state.shipments.filter(shipment => mine(shipment.branchId) && !shipment.receivedAt).length,
			print: state.printOrders.filter(order => order.status === 'delivered' && !order.receivedAt).length,
			overdue: overdueShipments(state.shipments, now, variant === 'branch' ? branchId : null).length,
		}
	}, [state, variant, branchId, now])

	return <MgShell
		variantClass={`is-${variant}`}
		brandIcon={copy.brandIcon}
		brand={copy.brand}
		home={route('/')}
		items={NAV[variant].map(({ label, to, icon, end, section, tone, badgeKey }) => ({ label, to: route(to), icon, end, section: section ?? '', tone: tone ?? '#8fc1a1', badge: badgeKey ? badges[badgeKey] : 0 }))}
		topLabel={variant === 'branch' ? branchName || copy.fallbackLabel : copy.fallbackLabel}
		role={copy.role}
		userSub={variant === 'branch' ? branchName || copy.role : copy.role}
		tasksHref={route('/tasks')}
		titleSuffix={copy.title}
		fallbackUser={copy.user}
		banner={<LoadError />}
	><Outlet /></MgShell>
}

function useBookflowFrame() {
	const context = useBookflow()
	const branchName = context.state.branches.find(branch => branch.id === context.branchId)?.name ?? ''
	return { ...context, branchName }
}

export default function PortalShell({ variant }: { variant: PortalVariant }) {
	return <BookflowProvider><Frame variant={variant} /></BookflowProvider>
}
