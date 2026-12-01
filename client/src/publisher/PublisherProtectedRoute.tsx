import { Navigate, Outlet, useLocation } from 'react-router-dom'

import { isPublisherLoggedIn } from '../services/auth'

/**
 * Nashriyot modulining himoyasi — boshqa modullar kabi umumiy sessiyaga
 * tayanadi (`/login` asosiy domenda, `SharedLoginEntry` orqali).
 *
 * Nashriyot paneliga faqat nashriyot roli bilan kiriladi.
 */
export default function PublisherProtectedRoute() {
	const location = useLocation()

	if (!isPublisherLoggedIn()) {
		return <Navigate to="/login" replace state={{ from: location }} />
	}

	return <Outlet />
}
