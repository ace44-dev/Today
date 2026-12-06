import { Navigate, Outlet, useLocation } from 'react-router-dom'

import { getAdminToken, getUserRole } from '../services/auth'

/**
 * Nashriyot modulining himoyasi — boshqa modullar kabi umumiy sessiyaga
 * tayanadi (`/login` asosiy domenda, `SharedLoginEntry` orqali).
 *
 * `publisher` (nashriyot/tipografiya) va `admin` rollari kira oladi.
 */
export default function PublisherProtectedRoute() {
	const location = useLocation()

	// Nashriyot modulini nashriyot xodimi va administrator ko'ra oladi.
	const role = getUserRole()
	if (!getAdminToken() || (role !== 'publisher' && role !== 'superadmin')) {
		return <Navigate to="/login" replace state={{ from: location }} />
	}

	return <Outlet />
}
