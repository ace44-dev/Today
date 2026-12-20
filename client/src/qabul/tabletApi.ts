import { useCallback, useEffect, useState } from 'react'

import { adminApi } from '../services/adminApi'
import type { CefrLevel, ExamMode, TabletPhase } from './flowTypes'

/** Serverdagi planshet holati (`/exam-tablets`). */
export type ServerTablet = {
	id: number
	name: string
	/** `qabul` — abituriyent testi, `imtihon` — guruh imtihoni. */
	kind: 'qabul' | 'imtihon'
	filialId: number
	filialName: string
	/** Oxirgi ~15 soniyada signal bergan. */
	online: boolean
	/** Shu qurilma (deviceId) ishlatayotgan planshet. */
	mine: boolean
	assignment: {
		studentId: string
		studentName: string
		subject: string
		mode: ExamMode
		cefr: CefrLevel | null
		phase: TabletPhase
		startedAt: string
		/** `paper` rejimida: guruh imtihonidagi topshirish yozuvi. */
		sittingId?: number | null
		/** `paper` rejimida: o'quvchi kirdi (`waiting`) yoki boshladi (`in_progress`). */
		sittingStatus?: 'waiting' | 'in_progress' | 'submitted' | 'absent' | null
	} | null
}

const DEVICE_KEY = 'today_tablet_device_id'

/** Qurilmaning doimiy identifikatori: planshetni "mening" ekanini serverga bildiradi. */
export function getDeviceId(): string {
	try {
		let id = window.localStorage.getItem(DEVICE_KEY)
		if (!id) {
			id = crypto.randomUUID()
			window.localStorage.setItem(DEVICE_KEY, id)
		}
		return id
	} catch {
		return 'device-without-storage'
	}
}

const post = (path: string, body: unknown) => adminApi<unknown>(path, { method: 'POST', body: JSON.stringify(body) })

export const getTablets = () => adminApi<ServerTablet[]>(`/exam-tablets?deviceId=${encodeURIComponent(getDeviceId())}`)
export const pingTablet = (id: number) => post(`/exam-tablets/${id}/ping`, { deviceId: getDeviceId() })
export const leaveTablet = (id: number) => post(`/exam-tablets/${id}/leave`, { deviceId: getDeviceId() })
export const assignTablet = (input: { studentId: string; subject: string; mode: ExamMode; cefr?: CefrLevel | null }) =>
	adminApi<{ tabletId: number }>('/exam-tablets/assign', {
		method: 'POST',
		body: JSON.stringify({ ...input, cefr: input.cefr ?? undefined }),
	})
export const setTabletPhase = (id: number, phase: Exclude<TabletPhase, 'test'>) =>
	adminApi<unknown>(`/exam-tablets/${id}/phase`, { method: 'PATCH', body: JSON.stringify({ phase }) })
/** Yangi qurilmani parolsiz ulash uchun bir martalik kod (10 daqiqa). */
export type TabletPairCode = { code: string; expiresAt: string; minutes: number }
export const createTabletPairCode = () => adminApi<TabletPairCode>('/exam-tablets/pair-code', { method: 'POST' })
/** Filialdagi shu turdagi planshetlar sonini belgilaydi (qabul 15 gacha, imtihon 30 gacha). */
export const setTabletCount = (kind: 'qabul' | 'imtihon', count: number) =>
	adminApi<ServerTablet[]>('/exam-tablets/count', { method: 'POST', body: JSON.stringify({ kind, count }) })
export const createTablet = (input: { name: string; kind: 'qabul' | 'imtihon' }) =>
	adminApi<ServerTablet>('/exam-tablets', { method: 'POST', body: JSON.stringify(input) })
export const renameTablet = (id: number, name: string) =>
	adminApi<ServerTablet>(`/exam-tablets/${id}`, { method: 'PATCH', body: JSON.stringify({ name }) })
export const deleteTablet = (id: number) => adminApi<unknown>(`/exam-tablets/${id}`, { method: 'DELETE' })
export const releaseTablet = (id: number) => adminApi<unknown>(`/exam-tablets/${id}/assignment`, { method: 'DELETE' })

/** Planshetlar holatini har `ms` da serverdan yangilab turadi. */
export function useTablets(ms = 3000) {
	const [tablets, setTablets] = useState<ServerTablet[]>([])
	const [loaded, setLoaded] = useState(false)
	const refresh = useCallback(async () => {
		try {
			setTablets(await getTablets())
		} catch {
			/* tarmoq uzilsa, oxirgi holat qoladi */
		} finally {
			setLoaded(true)
		}
	}, [])
	useEffect(() => {
		void refresh()
		const timer = window.setInterval(() => void refresh(), ms)
		return () => window.clearInterval(timer)
	}, [refresh, ms])
	return { tablets, loaded, refresh }
}
