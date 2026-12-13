import { BookOpen, ChartNoAxesCombined, ClipboardCheck, PackageOpen, Printer, ReceiptText } from 'lucide-react'
import { Outlet } from 'react-router-dom'

import MgShell from '../../bookflow/MgShell'
import { PublisherDataProvider, usePublisherData } from '../PublisherDataContext'
import '../publisher.css'

const NAV_ITEMS = [
	{ label: 'Umumiy ko‘rinish', to: '/', icon: ChartNoAxesCombined, end: true, section: 'ASOSIY', tone: '#7aa2ff' },
	{ label: 'Buyurtmalar', to: '/print-orders', icon: PackageOpen, end: false, section: 'ASOSIY', tone: '#c79bff' },
	{ label: 'Kitoblar', to: '/books', icon: BookOpen, end: false, section: 'KATALOG VA PUL', tone: '#4fd1a1' },
	{ label: 'Hisob-kitob', to: '/accounts', icon: ReceiptText, end: false, section: 'KATALOG VA PUL', tone: '#ff8fa3' },
	{ label: 'Vazifalar', to: '/tasks', icon: ClipboardCheck, end: false, section: 'ISH', tone: '#5fd4e6' },
] as const

function PublisherFrame({ preview }: { preview: boolean }) {
	const { loading, error, reload } = usePublisherData()
	const isPublisherSubdomain = window.location.hostname.toLowerCase().startsWith('publisher.')
	const route = (path: string) => preview || isPublisherSubdomain ? path : `/publisher${path === '/' ? '' : path}`

	return <MgShell
		variantClass="is-publisher"
		brandIcon={Printer}
		brand="NASHRIYOT"
		home={route('/')}
		items={NAV_ITEMS.map(item => ({ ...item, to: route(item.to), badge: 0 }))}
		topLabel="Today Press"
		role="Nashriyot xodimi"
		userSub="Nashriyot xodimi"
		tasksHref={route('/tasks')}
		titleSuffix="Today Nashriyot"
		fallbackUser="Nashriyot operatori"
		banner={error && <div className="pp-alert" role="alert">
			<p><strong>Xatolik</strong> · {error}</p>
			<button type="button" className="bf-btn is-ghost is-quiet" onClick={() => void reload()}>Qayta urinish</button>
		</div>}
	>
		{loading ? <div className="bf-empty">Ma’lumotlar yuklanmoqda…</div> : <Outlet context={{ today: new Date() }} />}
	</MgShell>
}

export default function PublisherShell({ preview = false }: { preview?: boolean }) {
	return <PublisherDataProvider mode={preview ? 'mock' : 'api'}><PublisherFrame preview={preview} /></PublisherDataProvider>
}
