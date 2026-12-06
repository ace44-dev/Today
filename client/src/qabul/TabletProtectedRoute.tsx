import { Navigate, Outlet, useLocation } from 'react-router-dom'

import { getAdminToken, getUserRole } from '../services/auth'

/** Planshet paneli himoyasi: `tablet` roli va administrator (sinash uchun) kira oladi. */
export default function TabletProtectedRoute() {
	const location = useLocation()
	const role = getUserRole()

	if (!getAdminToken() || (role !== 'tablet' && role !== 'superadmin')) {
		return <Navigate to="/login" replace state={{ from: location }} />
	}

	return <Outlet />
}
