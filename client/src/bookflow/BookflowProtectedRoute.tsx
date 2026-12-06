import { Navigate, Outlet, useLocation } from 'react-router-dom'

import { getAdminToken, getUserRole } from '../services/auth'

/** Ombor va filial modullari himoyasi: o'z roli va administrator kira oladi. */
export default function BookflowProtectedRoute({ role }: { role: 'warehouse' | 'branch' }) {
	const location = useLocation()
	const current = getUserRole()

	if (!getAdminToken() || (current !== role && current !== 'superadmin')) {
		return <Navigate to="/login" replace state={{ from: location }} />
	}

	return <Outlet />
}
