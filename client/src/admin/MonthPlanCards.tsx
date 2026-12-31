import { useEffect, useState } from 'react'
import { getMonthPlan, type MonthPlan } from '../services/academicApi'
import { getUserRole } from '../services/auth'
import { formatIsoDate } from '../services/dates'
import { getMyKpiHistory, type KpiHistoryItem } from '../services/kpiApi'
import { Dialog, money } from './ui'
import { kpiMoney, PLAN_EVENT, planHue } from './planText'
import { uzNum } from '../lib/num'

const num = (value: number) =>
	uzNum.format(Math.round(value))

function Card({
	value,
	label,
	tone = 'text-gray-900',
	valueClass = 'text-2xl',
	onClick,
	color,
}: {
	value: string
	label: string
	tone?: string
	valueClass?: string
	onClick?: () => void
	/** Reja rangi (qizil, sariq, yashil): berilsa tone o'rniga ishlatiladi. */
	color?: string
}) {
	const body = (
		<>
			<p className={`whitespace-nowrap font-bold tabular-nums ${valueClass} ${color ? '' : tone}`} style={color ? { color } : undefined}>{value}</p>
			<p className='mt-1 text-sm text-gray-500'>{label}</p>
		</>
	)
	const cls = 'rounded-2xl border border-gray-200 bg-white px-5 py-4 text-left'
	return onClick ? (
		<button
			type='button'
			onClick={onClick}
			className={`${cls} transition hover:border-green-300 hover:bg-green-50/40`}
		>
			{body}
		</button>
	) : (
		<div className={cls}>{body}</div>
	)
}

/**
 * Moliya tepasidagi 4 ta karta: oylik reja (guruhlardagi hamma o'quvchining kelishilgan to'lovi), rejadan yig'ilgani
 * (foiz shu summadan chiqadi),
 * bajarilgan foiz va mukofot (KPI). Mukofotni bosganda KPI tarixi ochiladi. `refreshKey` o'zgarsa qayta yuklanadi.
 */
export default function MonthPlanCards({ refreshKey }: { refreshKey: number }) {
	const [data, setData] = useState<MonthPlan | null>(null)
	const [history, setHistory] = useState<KpiHistoryItem[] | null>(null)
	const [open, setOpen] = useState(false)
	const isAccountant = getUserRole() === 'accountant' || getUserRole() === 'chief_accountant'

	useEffect(() => {
		let alive = true
		getMonthPlan()
			.then(result => {
				if (!alive) return
				setData(result)
				window.dispatchEvent(new CustomEvent(PLAN_EVENT, { detail: result }))
			})
			.catch(() => {
				if (alive) setData(null)
			})
		return () => {
			alive = false
		}
	}, [refreshKey])

	async function showHistory() {
		if (!data) return
		setOpen(true)
		setHistory(null)
		try {
			setHistory(await getMyKpiHistory(data.month))
		} catch {
			setHistory([])
		}
	}

	if (!data) return null
	const done = data.percent >= 100
	return (
		<>
			<div className='mb-4 grid grid-cols-2 gap-3 xl:grid-cols-[1fr_1fr_0.8fr_1.7fr]'>
				<Card value={num(data.plan)} label='Oylik plan' />
				<Card
					value={num(data.collected)}
					label={data.plan > data.collected ? `Yig'ilgan · qoldi ${num(data.plan - data.collected)}` : "Yig'ilgan"}
					tone='text-green-700'
				/>
				<Card
					value={data.plan > 0 || data.percentKind === 'average' ? `${data.percent.toFixed(1)}%` : '—'}
					label={data.percentKind === 'average' ? 'Moliyaçilar örtaça foizi' : data.plan > 0 ? 'Bajarilgan' : 'Plan qöyilmagan'}
					tone={done ? 'text-green-700' : 'text-gray-900'}
					color={data.plan > 0 ? `hsl(${planHue(data)} 75% 34%)` : undefined}
				/>
				<Card
					value={
						isAccountant && data.kpiMax > 0
							? `${kpiMoney(data, data.kpiNow, false)} / ${kpiMoney(data, data.kpiMax, false)}`
							: num(data.reward)
					}
					label={
						isAccountant && data.kpiMax > 0
							? 'KPI: olindi / töliq summa'
							: 'Mukofot'
					}
					tone={
						isAccountant &&
						data.minPercent > 0 &&
						data.percent < data.minPercent
							? 'text-amber-700'
							: 'text-gray-900'
					}
					valueClass={isAccountant && data.kpiMax > 0 ? 'text-xl sm:text-2xl' : 'text-2xl'}
					color={isAccountant && data.kpiMax > 0 ? `hsl(${planHue(data)} 75% 34%)` : undefined}
					onClick={isAccountant ? () => void showHistory() : undefined}
				/>
			</div>
			{open && (
				<Dialog title='KPI tarixi' onClose={() => setOpen(false)}>
					<p className='text-sm text-gray-500'>
						{data.month} · jami {money(data.reward)}
					</p>
					{history === null ? (
						<p className='py-6 text-center text-sm text-gray-500'>
							Yuklanmoqda…
						</p>
					) : history.length === 0 ? (
						<p className='py-6 text-center text-sm text-gray-500'>
							Bu oyda KPI yozuvi yöq.
						</p>
					) : (
						<ul className='max-h-[50vh] divide-y divide-gray-100 overflow-y-auto'>
							{history.map((item, index) => (
								<li
									key={`${item.at}-${index}`}
									className='flex items-center justify-between gap-3 py-2.5 text-sm'
								>
									<span className='min-w-0'>
										<b className='block truncate text-gray-900'>
											{item.source}
										</b>
										<span className='block truncate text-xs text-gray-500'>
											{item.detail} · {formatIsoDate(item.at)}
										</span>
									</span>
									<b
										className={`shrink-0 tabular-nums ${item.amount < 0 ? 'text-red-600' : 'text-green-700'}`}
									>
										{item.amount > 0 ? '+' : ''}
										{num(item.amount)}
									</b>
								</li>
							))}
						</ul>
					)}
				</Dialog>
			)}
		</>
	)
}
