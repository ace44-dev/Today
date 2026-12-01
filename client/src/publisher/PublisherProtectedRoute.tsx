import { Navigate, Outlet, useLocation } from 'react-router-dom'

import { isAdminLoggedIn } from '../services/auth'

/**
 * Nashriyot modulining himoyasi — boshqa modullar kabi umumiy sessiyaga
 * tayanadi (`/login` asosiy domenda, `SharedLoginEntry` orqali).
 *
 * Hozircha `admin`/`teacher` sessiyasi qabul qilinadi. `publisher` roli
 * DB'ga qo'shilgach shu yerda `isPublisherLoggedIn()` ishlatiladi.
 */
export default function PublisherProtectedRoute() {
	const location = useLocation()

	if (!isAdminLoggedIn()) {
		return <Navigate to="/login" replace state={{ from: location }} />
	}

	return <Outlet />
}
