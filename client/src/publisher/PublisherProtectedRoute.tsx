import ModuleGuard from '../admin/ModuleGuard'

/** Nashriyot moduli: nashriyot xodimi va superadmin kira oladi (umumiy sessiya, `/login` asosiy domenda). */
export default function PublisherProtectedRoute() {
	return <ModuleGuard roles={['publisher', 'superadmin']} />
}
