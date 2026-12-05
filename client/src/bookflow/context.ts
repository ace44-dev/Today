import { createContext } from 'react'

export interface Shared {
	now: Date
	branchId: string
	setBranchId: (id: string) => void
	/** Filial hisobiga bog'lanmagan (masalan, admin) bo'lsa — namuna uchun filialni almashtirish mumkin. */
	canSwitchBranch: boolean
	toast: (message: string, error?: boolean) => void
}

export const BookflowContext = createContext<Shared | null>(null)
