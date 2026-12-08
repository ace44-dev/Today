import ModuleGuard from '../admin/ModuleGuard'

/** Planshet paneli himoyasi: `tablet` roli va superadmin (sinash uchun) kira oladi. */
export default function TabletProtectedRoute() {
	return <ModuleGuard roles={['tablet', 'superadmin']} />
}
