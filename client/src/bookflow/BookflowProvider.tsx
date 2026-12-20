import { useCallback, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react'
import { X } from 'lucide-react'

import { getAdminUser } from '../services/auth'
import { BookflowContext, type Shared } from './context'
import { getBookflowState, refreshBookflow, subscribeBookflow } from './store'

const BRANCH_KEY = 'today_bookflow_demo_branch'

type Toast = { message: string; error: boolean }

export function BookflowProvider({ children }: { children: ReactNode }) {
	const state = useSyncExternalStore(subscribeBookflow, getBookflowState)
	const [now, setNow] = useState(() => new Date())
	const [message, setMessage] = useState<Toast | null>(null)
	const user = getAdminUser()
	const ownBranch = useMemo(
		() => {
			if (user?.role !== 'branch') return null
			const byFilial = user.filialId == null ? undefined : state.branches.find(branch => branch.filialId === user.filialId)
			return (byFilial ?? state.branches.find(branch => branch.name.toLowerCase() === user.branchName?.trim().toLowerCase()))?.id ?? null
		},
		[state.branches, user],
	)
	const [picked, setPicked] = useState(() => window.localStorage.getItem(BRANCH_KEY) ?? '')
	const branchId = ownBranch ?? (state.branches.some(branch => branch.id === picked) ? picked : state.branches[0]?.id ?? '')

	useEffect(() => {
		const timer = window.setInterval(() => setNow(new Date()), 60_000)
		return () => window.clearInterval(timer)
	}, [])
	// Ma'lumot serverdan: ochilganda, oynaga qaytilganda va har yarim daqiqada yangilanadi.
	useEffect(() => {
		void refreshBookflow()
		const onFocus = () => void refreshBookflow()
		window.addEventListener('focus', onFocus)
		const timer = window.setInterval(onFocus, 30_000)
		return () => {
			window.removeEventListener('focus', onFocus)
			window.clearInterval(timer)
		}
	}, [])
	useEffect(() => {
		if (!message) return
		const timer = window.setTimeout(() => setMessage(null), 4200)
		return () => window.clearTimeout(timer)
	}, [message])

	const setBranchId = useCallback((id: string) => {
		window.localStorage.setItem(BRANCH_KEY, id)
		setPicked(id)
	}, [])
	const toast = useCallback((text: string, error = false) => setMessage({ message: text, error }), [])

	const value = useMemo<Shared>(
		() => ({ now, branchId, setBranchId, canSwitchBranch: ownBranch === null, toast }),
		[now, branchId, setBranchId, ownBranch, toast],
	)

	return <BookflowContext.Provider value={value}>
		{children}
		{message && <div className={`bf-toast${message.error ? ' is-error' : ''}`} role="status" aria-live="polite">
			<span>{message.message}</span>
			<button type="button" onClick={() => setMessage(null)} aria-label="Yopiş"><X size={14} /></button>
		</div>}
	</BookflowContext.Provider>
}

