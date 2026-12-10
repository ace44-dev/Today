import { useMemo } from 'react'
import { BookOpen, ChartNoAxesCombined, ClipboardCheck, ClipboardList, FileBarChart, PackageOpen, Printer, ReceiptText } from 'lucide-react'
import { Outlet, useNavigate } from 'react-router-dom'

import { useSpineCollapsed } from '../../bookflow/hooks'
import Spine from '../../bookflow/Spine'
import NotificationBell from '../../components/NotificationBell'
import { getAdminUser, logoutAdmin } from '../../services/auth'
import { PublisherDataProvider, usePublisherData } from '../PublisherDataContext'
import '../../bookflow/bookflow.css'
import '../publisher.css'

const NAV_ITEMS = [
	{ label: 'Umumiy ko‘rinish', to: '/', icon: ChartNoAxesCombined, end: true },
	{ label: 'Buyurtmalar', to: '/orders', icon: ClipboardList, end: false },
	{ label: 'Ombor buyurtmalari', to: '/print-orders', icon: PackageOpen, end: false },
	{ label: 'Kitoblar', to: '/books', icon: BookOpen, end: false },
	{ label: 'Hisob-kitob', to: '/accounts', icon: ReceiptText, end: false },
	{ label: 'Hisobotlar', to: '/reports', icon: FileBarChart, end: false },
	{ label: 'Vazifalar', to: '/tasks', icon: ClipboardCheck, end: false },
] as const

function PublisherFrame({ preview }: { preview: boolean }) {
	const navigate = useNavigate()
	const { loading, error, reload, orders } = usePublisherData()
	const [collapsed, toggle] = useSpineCollapsed()
	const userName = getAdminUser()?.fullName ?? 'Nashriyot operatori'
	const isPublisherSubdomain = window.location.hostname.toLowerCase().startsWith('publisher.')
	const route = (path: string) => preview || isPublisherSubdomain ? path : `/publisher${path === '/' ? '' : path}`
	const newCount = useMemo(() => orders.filter(order => order.status === 'new').length, [orders])

	function handleSignOut() {
		logoutAdmin(true)
		navigate('/login', { replace: true })
	}

	return <div className={`bf-app${collapsed ? ' is-collapsed' : ''}`}>
		<Spine
			collapsed={collapsed}
			onToggle={toggle}
			brandIcon={Printer}
			brand="TODAY"
			accent="PRESS"
			sub="NASHRIYOT TIZIMI"
			home={route('/')}
			items={NAV_ITEMS.map(item => ({ ...item, to: route(item.to), badge: item.to === '/orders' ? newCount : 0 }))}
			userName={userName}
			role="NASHRIYOT XODIMI"
			bell={<NotificationBell spine tasksHref={route('/tasks')} />}
			onSignOut={handleSignOut}
		/>
		<div className="bf-body">
			<main className="bf-main">
				{error && <div className="pp-alert" role="alert">
					<p><strong>Xatolik</strong> · {error}</p>
					<button type="button" className="bf-btn is-ghost is-quiet" onClick={() => void reload()}>Qayta urinish</button>
				</div>}
				{loading ? <div className="bf-empty">Ma’lumotlar yuklanmoqda…</div> : <Outlet context={{ today: new Date() }} />}
			</main>
		</div>
	</div>
}

export default function PublisherShell({ preview = false }: { preview?: boolean }) {
	return <PublisherDataProvider mode={preview ? 'mock' : 'api'}><PublisherFrame preview={preview} /></PublisherDataProvider>
}
