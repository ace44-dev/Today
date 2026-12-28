import { confirmAction } from '../confirmStore'
import { useState, type FormEvent } from 'react'
import { BookOpenCheck, CircleDollarSign, GraduationCap, HandCoins, History, Layers, Search, Undo2, UserRoundCheck, Wallet } from 'lucide-react'

import { useBookflow } from '../useBookflow'
import { cashInHand, formatSum, saleOwed, saleTotal, studentsOwe } from '../selectors'
import type { Sale } from '../types'
import { BookCell, Kpi, Modal, MoneyFlow, PageHead } from '../ui'
import { LineTabs, RowMenu, SortTh } from '../controls'
import { useSort } from '../hooks'
import { fmtDate, fmtDateTime } from '../format'
import MoneyInput from '../../components/MoneyInput';
import HandOutDialog from './HandOutDialog'

type Tab = 'all' | 'owing'

/** Filial: o'quvchilarga berilgan kitoblar, olingan pul va o'quvchilarning qarzi. */
export default function BranchSales() {
	const { state, branchId, actions, report } = useBookflow()
	const [tab, setTab] = useState<Tab>('all')
	const [query, setQuery] = useState('')
	const [openId, setOpenId] = useState<string | null>(null)
	const [amount, setAmount] = useState('')
	const [giving, setGiving] = useState(false)

	const mine = state.sales.filter(item => item.branchId === branchId)
	const active = mine.find(item => item.id === openId) ?? null
	const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1).getTime()
	const thisMonth = mine.filter(item => new Date(item.createdAt).getTime() >= monthStart)
	const monthBooks = thisMonth.reduce((sum, item) => sum + item.quantity, 0)
	const monthStudents = new Set(thisMonth.map(item => item.studentId ?? item.studentName.trim().toLowerCase())).size
	const monthWorth = thisMonth.reduce((sum, item) => sum + saleTotal(item), 0)
	const cash = cashInHand(mine, state.payments, branchId)
	const owed = studentsOwe(mine, branchId)
	const owing = mine.filter(item => saleOwed(item) > 0)
	const needle = query.trim().toLowerCase()
	const filtered = (tab === 'owing' ? owing : mine).filter(item => !needle || item.studentName.toLowerCase().includes(needle))
	const { sorted: rows, sort, toggle } = useSort(filtered, {
		date: item => new Date(item.createdAt).getTime(),
		student: item => item.studentName,
		total: item => saleTotal(item),
		owed: item => saleOwed(item),
	}, { key: 'date', dir: 'desc' })

	function open(sale: Sale) {
		setOpenId(sale.id)
		setAmount(saleOwed(sale) > 0 ? String(saleOwed(sale)) : '')
	}

	async function submit(event: FormEvent) {
		event.preventDefault()
		if (active && await report(actions.collectSale(active.id, Number(amount)), 'Pul qabul qilindi.')) setOpenId(null)
	}

	async function cancel(sale: Sale) {
		const refund = sale.paid > 0 ? ` Öquvçidan olingan ${formatSum(sale.paid)} sömni qaytarişingiz kerak.` : ''
		if (!(await confirmAction({ title: 'Berişni bekor qiliş', message: `${sale.studentName} · ${sale.quantity} dona berilişini bekor qilasizmi? Kitob filial qoldiğiga qaytadi.${refund}`, confirmLabel: 'Bekor qiliş', danger: true }))) return
		if (await report(actions.voidSale(sale.id), 'Beriş bekor qilindi, kitob qoldiqqa qaytdi.')) setOpenId(null)
	}

	return <div className="bf-view">
		<PageHead icon={GraduationCap} title="Kitob sotiş">
			<button type="button" className="bf-btn" onClick={() => setGiving(true)}><UserRoundCheck size={14} /> Kitob beriş</button>
		</PageHead>
		<MoneyFlow step={0} />

		<section className="bf-kpis is-three" aria-label="Pul va kitob körsatkiçlari">
			<Kpi hero label="OMBORGA TOPŞIRILMAGAN" value={formatSum(cash)} unit="söm" icon={<Wallet size={14} />} foot={cash > 0 ? <>Öquvçilardan olingan, omborga hali berilmagan</> : <>Hammasi topşirilgan</>} />
			<Kpi danger={owed > 0} label="ÖQUVÇILAR QARZI" value={formatSum(owed)} unit="söm" icon={<CircleDollarSign size={14} />} foot={owing.length > 0 ? <>{owing.length} ta öquvçi qarzdor</> : <>Qarzdor yöq</>} />
			<Kpi label="BU OY BERILGAN KITOB" value={monthBooks} unit="dona" icon={<BookOpenCheck size={14} />} foot={<>{monthStudents} ta öquvçiga · {formatSum(monthWorth)} söm</>} />
		</section>

		<LineTabs value={tab} onChange={setTab} tabs={[
			{ key: 'all', label: 'Hammasi', icon: Layers, count: mine.length },
			{ key: 'owing', label: 'Qarzdorlar', icon: HandCoins, count: owing.length },
		]} />

		<div className="bf-toolbar">
			<label className="bf-search"><Search size={13} /><input type="search" placeholder="Öquvçi ismi" value={query} onChange={event => setQuery(event.target.value)} aria-label="Qidiriş" /></label>
		</div>

		<div className="bf-table-wrap">
			<table className="bf-data-table">
				<thead><tr>
					<SortTh id="date" label="Sana" sort={sort} onSort={toggle} />
					<SortTh id="student" label="Öquvçi" sort={sort} onSort={toggle} />
					<th>Kitob</th>
					<SortTh id="total" label="Narxi" sort={sort} onSort={toggle} className="is-num" />
					<th className="is-num">Olingan</th>
					<SortTh id="owed" label="Qarz" sort={sort} onSort={toggle} className="is-num" />
					<th className="bf-col-act"><span className="bf-sr">Amallar</span></th>
				</tr></thead>
				<tbody>{rows.map(item => {
					const left = saleOwed(item)
					return <tr key={item.id}>
						<td className="bf-nowrap">{fmtDate(item.createdAt)}</td>
						<td><span className="bf-strong">{item.studentName}</span>{item.note && <small className="bf-sub">{item.note}</small>}</td>
						<td><BookCell state={state} bookId={item.bookId} extra={`${item.quantity} dona`} /></td>
						<td className="is-num bf-nowrap">{formatSum(saleTotal(item))} <small className="bf-faint">söm</small></td>
						<td className="is-num bf-nowrap">{formatSum(item.paid)} <small className="bf-faint">söm</small></td>
						<td className="is-num bf-nowrap">{left > 0 ? <b className="bf-minus">{formatSum(left)} söm</b> : <span className="bf-faint">—</span>}</td>
						<td className="bf-col-act"><div className="bf-row-actions">
							{left > 0 && <button type="button" className="bf-btn is-ghost is-quiet" onClick={() => open(item)}><HandCoins size={12} /> Pul oliş</button>}
							<RowMenu items={[
								{ label: 'Tölov tarixi', icon: History, onClick: () => open(item) },
								{ label: 'Berişni bekor qiliş', icon: Undo2, danger: true, onClick: () => cancel(item) },
							]} />
						</div></td>
					</tr>
				})}</tbody>
			</table>
			{rows.length === 0 && <div className="bf-empty">{tab === 'owing' ? 'Qarzdor öquvçi yöq.' : 'Hali öquvçiga kitob berilmagan.'}</div>}
		</div>

		{giving && <HandOutDialog onClose={() => setGiving(false)} />}

		{active && <Modal kicker="ÖQUVÇI" title={active.studentName} onClose={() => setOpenId(null)}>
			<form onSubmit={submit}>
				<BookCell state={state} bookId={active.bookId} extra={`${active.quantity} dona · ${formatSum(saleTotal(active))} söm`} />
				<div className="bf-table-wrap">
					<table className="bf-data-table is-flush">
						<thead><tr><th>Olingan pul</th><th className="is-num">Summa</th></tr></thead>
						<tbody>
							{active.payments.map(item => <tr key={item.id}><td className="bf-nowrap">{fmtDateTime(item.at)}</td><td className="is-num bf-nowrap"><b>{formatSum(item.amount)}</b> <small className="bf-faint">söm</small></td></tr>)}
							{active.payments.length === 0 && <tr><td colSpan={2} className="bf-faint">Hali pul olinmagan.</td></tr>}
						</tbody>
						<tfoot><tr><td>Qarz</td><td className="is-num">{saleOwed(active) > 0 ? <b className="bf-minus">{formatSum(saleOwed(active))} söm</b> : 'Yöq'}</td></tr></tfoot>
					</table>
				</div>
				{saleOwed(active) > 0 && <label className="bf-field"><span className="bf-field-label">Yangi olingan pul (söm)</span>
					<MoneyInput decimals required autoFocus min={1} max={saleOwed(active)} value={amount} onChange={event => setAmount(event.target.value)} />
				</label>}
				<footer className="bf-modal-foot">
					<button type="button" className="bf-btn bf-btn-danger is-ghost" onClick={() => cancel(active)}><Undo2 size={14} /> Berişni bekor qiliş</button>
					<span className="bf-grow" />
					<button type="button" className="bf-btn is-ghost" onClick={() => setOpenId(null)}>Yopiş</button>
					{saleOwed(active) > 0 && <button type="submit" className="bf-btn"><HandCoins size={14} /> Qabul qiliş</button>}
				</footer>
			</form>
		</Modal>}
	</div>
}
