import ModuleGuard from '../admin/ModuleGuard'

/** Ombor va filial modullari himoyasi: o'z roli va superadmin kira oladi. */
export default function BookflowProtectedRoute({ role }: { role: 'warehouse' | 'branch' }) {
	return <ModuleGuard roles={[role, 'superadmin']} />
}
