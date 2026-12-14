import { confirmAction } from '../confirmStore'
import { useState, type FormEvent } from 'react'
import { CircleDollarSign, Coins, GraduationCap, HandCoins, History, Layers, Search, Undo2, Wallet } from 'lucide-react'

import { useBookflow } from '../useBookflow'
import { cashInHand, collectedFromStudents, formatSum, handedOverTotal, saleOwed, saleTotal, studentsOwe } from '../selectors'
import type { Sale } from '../types'
import { BookCell, Kpi, Modal, PageHead } from '../ui'
import { LineTabs, RowMenu, SortTh } from '../controls'
import { useSort } from '../hooks'
import { fmtDate, fmtDateTime } from '../format'
import MoneyInput from '../../components/MoneyInput';

type Tab = 'all' | 'owing'

/** Filial: o'quvchilarga berilgan kitoblar, olingan pul va o'quvchilarning qarzi. */
export default function BranchSales() {
	const { state, branchId, actions, report } = useBookflow()
	const [tab, setTab] = useState<Tab>('all')
	const [query, setQuery] = useState('')
	const [openId, setOpenId] = useState<string | null>(null)
	const [amount, setAmount] = useState('')

	const mine = state.sales.filter(item => item.branchId === branchId)
	const active = mine.find(item => item.id === openId) ?? null
	const collected = collectedFromStudents(mine, branchId)
	const handedOver = handedOverTotal(state.payments, branchId)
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
		const refund = sale.paid > 0 ? ` O‘quvchidan olingan ${formatSum(sale.paid)} so‘mni qaytarishingiz kerak.` : ''
		if (!(await confirmAction({ title: 'Berishni bekor qilish', message: `${sale.studentName} · ${sale.quantity} dona berilishini bekor qilasizmi? Kitob filial qoldig‘iga qaytadi.${refund}`, confirmLabel: 'Bekor qilish', danger: true }))) return
		if (await report(actions.voidSale(sale.id), 'Berish bekor qilindi, kitob qoldiqqa qaytdi.')) setOpenId(null)
	}

	return <div className="bf-view">
		<PageHead icon={GraduationCap} title="O‘quvchilar va pul" />

		<section className="bf-kpis is-three" aria-label="Pul ko‘rsatkichlari">
			<Kpi hero label="QO‘LDA QOLGAN PUL" value={formatSum(cashInHand(mine, state.payments, branchId))} unit="so‘m" icon={<Wallet size={14} />} foot={<>Yig‘ilgan {formatSum(collected)} − topshirilgan {formatSum(handedOver)}</>} />
			<Kpi danger={owed > 0} label="O‘QUVCHILAR QARZI" value={formatSum(owed)} unit="so‘m" icon={<CircleDollarSign size={14} />} foot={<>{owing.length} ta berishda to‘liq to‘lanmagan</>} />
			<Kpi label="JAMI YIG‘ILGAN" value={formatSum(collected)} unit="so‘m" icon={<Coins size={14} />} foot={<>{mine.length} ta berish</>} />
		</section>

		<LineTabs value={tab} onChange={setTab} tabs={[
			{ key: 'all', label: 'Hammasi', icon: Layers, count: mine.length },
			{ key: 'owing', label: 'Qarzdorlar', icon: HandCoins, count: owing.length },
		]} />

		<div className="bf-toolbar">
			<label className="bf-search"><Search size={13} /><input type="search" placeholder="O‘quvchi ismi" value={query} onChange={event => setQuery(event.target.value)} aria-label="Qidirish" /></label>
		</div>

		<div className="bf-table-wrap">
			<table className="bf-data-table">
				<thead><tr>
					<SortTh id="date" label="Sana" sort={sort} onSort={toggle} />
					<SortTh id="student" label="O‘quvchi" sort={sort} onSort={toggle} />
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
						<td className="is-num bf-nowrap">{formatSum(saleTotal(item))} <small className="bf-faint">so‘m</small></td>
						<td className="is-num bf-nowrap">{formatSum(item.paid)} <small className="bf-faint">so‘m</small></td>
						<td className="is-num bf-nowrap">{left > 0 ? <b className="bf-minus">{formatSum(left)} so‘m</b> : <span className="bf-faint">—</span>}</td>
						<td className="bf-col-act"><div className="bf-row-actions">
							{left > 0 && <button type="button" className="bf-btn is-ghost is-quiet" onClick={() => open(item)}><HandCoins size={12} /> Pul olish</button>}
							<RowMenu items={[
								{ label: 'To‘lov tarixi', icon: History, onClick: () => open(item) },
								{ label: 'Berishni bekor qilish', icon: Undo2, danger: true, onClick: () => cancel(item) },
							]} />
						</div></td>
					</tr>
				})}</tbody>
			</table>
			{rows.length === 0 && <div className="bf-empty">{tab === 'owing' ? 'Qarzdor o‘quvchi yo‘q.' : 'Hali o‘quvchiga kitob berilmagan.'}</div>}
		</div>

		{active && <Modal kicker="O‘QUVCHI" title={active.studentName} onClose={() => setOpenId(null)}>
			<form onSubmit={submit}>
				<BookCell state={state} bookId={active.bookId} extra={`${active.quantity} dona · ${formatSum(saleTotal(active))} so‘m`} />
				<div className="bf-table-wrap">
					<table className="bf-data-table is-flush">
						<thead><tr><th>Olingan pul</th><th className="is-num">Summa</th></tr></thead>
						<tbody>
							{active.payments.map(item => <tr key={item.id}><td className="bf-nowrap">{fmtDateTime(item.at)}</td><td className="is-num bf-nowrap"><b>{formatSum(item.amount)}</b> <small className="bf-faint">so‘m</small></td></tr>)}
							{active.payments.length === 0 && <tr><td colSpan={2} className="bf-faint">Hali pul olinmagan.</td></tr>}
						</tbody>
						<tfoot><tr><td>Qarz</td><td className="is-num">{saleOwed(active) > 0 ? <b className="bf-minus">{formatSum(saleOwed(active))} so‘m</b> : 'Yo‘q'}</td></tr></tfoot>
					</table>
				</div>
				{saleOwed(active) > 0 && <label className="bf-field"><span className="bf-field-label">Yangi olingan pul (so‘m)</span>
					<MoneyInput decimals required autoFocus min={1} max={saleOwed(active)} value={amount} onChange={event => setAmount(event.target.value)} />
				</label>}
				<footer className="bf-modal-foot">
					<button type="button" className="bf-btn bf-btn-danger is-ghost" onClick={() => cancel(active)}><Undo2 size={14} /> Berishni bekor qilish</button>
					<span className="bf-grow" />
					<button type="button" className="bf-btn is-ghost" onClick={() => setOpenId(null)}>Yopish</button>
					{saleOwed(active) > 0 && <button type="submit" className="bf-btn"><HandCoins size={14} /> Qabul qilish</button>}
				</footer>
			</form>
		</Modal>}
	</div>
}
