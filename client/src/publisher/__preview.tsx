import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter, Navigate, Route, Routes } from 'react-router-dom'

import '../index.css'
import AccountsPage from './AccountsPage'
import BooksPage from './BooksPage'
import DashboardPage from './DashboardPage'
import OrdersPage from './OrdersPage'
import ReportsPage from './ReportsPage'
import PublisherShell from './components/PublisherShell'

/**
 * FAQAT KO'RISH UCHUN. Login umumiy (`AdminLogin`), shuning uchun bu
 * preview himoyasiz ochiladi. `App.tsx` ga `nashriyot.` subdomain
 * marshruti qo'shilgach bu fayl va `client/publisher-preview.html`
 * o'chiriladi.
 */
const container = document.getElementById('root')
const previewPath = new URLSearchParams(window.location.search).get('route') ?? '/'

if (container) {
	createRoot(container).render(
		<StrictMode>
			<MemoryRouter initialEntries={[previewPath]}>
				<Routes>
					<Route path="/" element={<PublisherShell preview />}>
						<Route index element={<DashboardPage />} />
						<Route path="orders" element={<OrdersPage />} />
						<Route path="books" element={<BooksPage />} />
						<Route path="accounts" element={<AccountsPage />} />
						<Route path="reports" element={<ReportsPage />} />
					</Route>
					<Route path="*" element={<Navigate to="/" replace />} />
				</Routes>
			</MemoryRouter>
		</StrictMode>,
	)
}
