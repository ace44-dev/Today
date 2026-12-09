import { useState } from 'react'
import { AlertTriangle, CalendarDays, CheckCircle2, ClipboardCheck, Columns3, Layers, Printer, Search, Send, Store, Truck } from 'lucide-react'

import { useBookflow } from '../useBookflow'
import { addDays, branchName, countCopies, isoDate, outstandingLines, REQUEST_STATE_LABEL, requestState, shippedQuantity, stockOf } from '../selectors'
import { WAREHOUSE, type BookRequest, type RequestState } from '../types'
import { BookCell, Modal, PageHead } from '../ui'
import { LineTabs, MultiSelect, SelectCtl, SortTh } from '../controls'
import { useSort, useStoredSet } from '../hooks'
import { RequestTrack, StatusPill } from '../track'
import { REQUEST_ICON, REQUEST_STATUS_TONE, trackSteps } from '../trackSteps'
import { fmtDate, summarize, valuesToLines } from '../format'

type Tab = 'action' | 'ordered' | 'shipped' | 'closed' | 'all'
type Period = 'all' | '7' | '30' | '90'

const STATUSES: RequestState[] = ['new', 'ordered', 'partial', 'shipped', 'closed', 'cancelled']
const TABS: { key: Tab; label: string; icon: typeof Layers; match: (status: RequestState) => boolean }[] = [
	{ key: 'action', label: 'Ko‘rib chiqish kerak', icon: ClipboardCheck, match: status => status === 'new' || status === 'partial' },
	{ key: 'ordered', label: 'Tipografiyada', icon: Printer, match: status => status === 'ordered' },
	{ key: 'shipped', label: 'Yo‘lda', icon: Truck, match: status => status === 'shipped' },
	{ key: 'closed', label: 'Yopilgan', icon: CheckCircle2, match: status => status === 'closed' || status === 'cancelled' },
	{ key: 'all', label: 'Hammasi', icon: Layers, match: () => true },
]
const COLUMNS = [
	{ value: 'track', label: 'Jarayon' },
	{ value: 'status', label: 'Holat' },
	{ value: 'books', label: 'Kitoblar' },
	{ value: 'progress', label: 'Yuborilgan' },
	{ value: 'date', label: 'Sana' },
]
const LATE_DAYS = 3
const DAY = 86_400_000

export default function WarehouseRequests() {
	const { state, now, actions, report } = useBookflow()
	const [tab, setTab] = useState<Tab>('action')
	const [query, setQuery] = useState('')
	const [branch, setBranch] = useState('all')
	const [period, setPeriod] = useState<Period>('all')
	const [statuses, setStatuses] = useState<string[]>(STATUSES)
	const [columns, setColumns] = useStoredSet('bf.columns.wh-requests', COLUMNS.map(item => item.value))
	const [openId, setOpenId] = useState<string | null>(null)
	const [ship, setShip] = useState<Record<string, string>>({})
	const [print, setPrint] = useState<Record<string, string>>({})
	const [due, setDue] = useState('')

	const active = state.requests.find(item => item.id === openId) ?? null
	const statusOf = (item: BookRequest) => requestState(item, state)
	const sentOf = (item: BookRequest) => item.lines.reduce((sum, line) => sum + Math.min(shippedQuantity(item, state.shipments, line.bookId), line.quantity), 0)
	const isLate = (item: BookRequest) => ['new', 'ordered', 'partial'].includes(statusOf(item)) && (now.getTime() - new Date(item.createdAt).getTime()) / DAY >= LATE_DAYS
	const shortOf = (item: BookRequest) => ['new', 'partial', 'ordered'].includes(statusOf(item)) && !item.cancelled
		? outstandingLines(item, state.shipments).filter(line => stockOf(state, WAREHOUSE, line.bookId) < line.quantity)
		: []

	const needle = query.trim().toLowerCase()
	const since = period === 'all' ? 0 : now.getTime() - Number(period) * DAY
	const matchTab = TABS.find(entry => entry.key === tab)!.match
	const filtered = state.requests.filter(item => matchTab(statusOf(item))
		&& (branch === 'all' || item.branchId === branch)
		&& statuses.includes(statusOf(item))
		&& new Date(item.createdAt).getTime() >= since
		&& (!needle || item.number.toLowerCase().includes(needle) || branchName(state, item.branchId).toLowerCase().includes(needle) || summarize(state, item.lines, 99).toLowerCase().includes(needle)))
	const { sorted: shown, sort, toggle } = useSort(filtered, {
		number: item => item.number,
		branch: item => branchName(state, item.branchId),
		status: item => STATUSES.indexOf(statusOf(item)),
		progress: item => sentOf(item) / Math.max(countCopies(item.lines), 1),
		date: item => new Date(item.createdAt).getTime(),
	}, { key: 'date', dir: 'asc' })
	const show = (key: string) => columns.includes(key)
	const statusOptions = STATUSES.map(key => ({ value: key, label: REQUEST_STATE_LABEL[key], icon: REQUEST_ICON[key], tone: REQUEST_STATUS_TONE[key], count: state.requests.filter(item => statusOf(item) === key).length }))
	const filtering = query !== '' || branch !== 'all' || period !== 'all' || statuses.length !== STATUSES.length
	const waiting = state.requests.filter(item => matchTabAction(statusOf(item))).length

	/** Ochilganda: omborda borini yuborishga, yetmaganini tipografiyaga to'ldirib qo'yamiz. */
	function open(request: BookRequest) {
		const left = outstandingLines(request, state.shipments)
		const queued = (bookId: string) => state.printOrders
			.filter(order => request.printOrderIds.includes(order.id) && !order.receivedAt)
			.reduce((sum, order) => sum + order.lines.filter(line => line.bookId === bookId).reduce((s, line) => s + line.quantity, 0), 0)
		const nextShip: Record<string, string> = {}
		const nextPrint: Record<string, string> = {}
		for (const line of left) {
			const have = stockOf(state, WAREHOUSE, line.bookId)
			const give = Math.min(line.quantity, have)
			if (give > 0) nextShip[line.bookId] = String(give)
			const missing = line.quantity - have - queued(line.bookId)
			if (missing > 0) nextPrint[line.bookId] = String(missing)
		}
		setShip(nextShip)
		setPrint(nextPrint)
		setDue(isoDate(addDays(now, state.paymentTermDays)))
		setOpenId(request.id)
	}

	function resetFilters() {
		setQuery('')
		setBranch('all')
		setPeriod('all')
		setStatuses(STATUSES)
	}

	const left = active ? outstandingLines(active, state.shipments) : []
	const queuedPrint = active ? state.printOrders.filter(order => active.printOrderIds.includes(order.id) && !order.receivedAt) : []
	const shipLines = valuesToLines(ship)
	const printLines = valuesToLines(print)

	return <div className="bf-view">
		<PageHead title="Filial so‘rovlari" sub={waiting > 0 ? `${waiting} ta so‘rov ko‘rib chiqishni kutmoqda` : 'Hamma so‘rov ko‘rib chiqilgan'} />

		<LineTabs value={tab} onChange={setTab} tabs={TABS.map(entry => ({ key: entry.key, label: entry.label, icon: entry.icon, count: state.requests.filter(item => entry.match(statusOf(item))).length }))} />

		<div className="bf-toolbar">
			<label className="bf-search"><Search size={13} /><input type="search" placeholder="Raqam, filial yoki kitob" value={query} onChange={event => setQuery(event.target.value)} aria-label="Qidirish" /></label>
			<SelectCtl dark icon={CalendarDays} label="Davr" value={period} onChange={value => setPeriod(value as Period)} options={[{ value: 'all', label: 'Barcha vaqt' }, { value: '7', label: 'So‘nggi 7 kun' }, { value: '30', label: 'So‘nggi 30 kun' }, { value: '90', label: 'So‘nggi 90 kun' }]} />
			<SelectCtl icon={Store} label="Filial" value={branch} onChange={setBranch} options={[{ value: 'all', label: 'Barcha filiallar' }, ...state.branches.map(item => ({ value: item.id, label: item.name }))]} />
			<MultiSelect label={statuses.length === STATUSES.length ? 'Barcha holatlar' : `${statuses.length} ta holat`} options={statusOptions} selected={statuses} onChange={setStatuses} />
			{filtering && <button type="button" className="bf-link" onClick={resetFilters}>Tozalash</button>}
			<span className="bf-grow" />
			<MultiSelect icon={Columns3} label="Ustunlar" options={COLUMNS} selected={columns} onChange={setColumns} />
		</div>

		<div className="bf-table-wrap">
			<table className="bf-data-table">
				<thead><tr>
					<SortTh id="branch" label="Filial" sort={sort} onSort={toggle} />
					<SortTh id="number" label="So‘rov" sort={sort} onSort={toggle} />
					{show('track') && <th>Jarayon</th>}
					{show('status') && <SortTh id="status" label="Holat" sort={sort} onSort={toggle} />}
					{show('books') && <th>Kitoblar</th>}
					{show('progress') && <SortTh id="progress" label="Yuborilgan" sort={sort} onSort={toggle} />}
					{show('date') && <SortTh id="date" label="Sana" sort={sort} onSort={toggle} />}
					<th className="bf-col-act"><span className="bf-sr">Amallar</span></th>
				</tr></thead>
				<tbody>{shown.map(item => {
					const status = statusOf(item)
					const requested = countCopies(item.lines)
					const sent = sentOf(item)
					const missing = shortOf(item)
					return <tr key={item.id} className={status === 'cancelled' ? 'is-muted' : undefined}>
						<td><span className="bf-strong">{branchName(state, item.branchId)}</span></td>
						<td><span className="bf-id">{item.number}</span></td>
						{show('track') && <td><RequestTrack steps={trackSteps(item, state, status)} /></td>}
						{show('status') && <td><StatusPill status={status} /></td>}
						{show('books') && <td className="bf-cell-books" title={summarize(state, item.lines, 10)}>{summarize(state, item.lines, 1)}{missing.length > 0 && <span className="bf-tag is-danger" title={missing.map(line => `${state.books.find(book => book.id === line.bookId)?.title}: omborda ${stockOf(state, WAREHOUSE, line.bookId)}, kerak ${line.quantity}`).join('\n')}><AlertTriangle size={10} />Yetmaydi</span>}</td>}
						{show('progress') && <td><div className="bf-progress" title={`${sent} / ${requested} dona yuborilgan`}><span><i style={{ width: `${Math.min(100, (sent / Math.max(requested, 1)) * 100)}%` }} /></span><small>{sent}/{requested}</small></div></td>}
						{show('date') && <td className="bf-nowrap">{fmtDate(item.createdAt)}{isLate(item) && <span className="bf-tag is-warn"><AlertTriangle size={10} />Kechikdi</span>}</td>}
						<td className="bf-col-act"><div className="bf-row-actions">
							{['new', 'partial', 'ordered'].includes(status) && <button type="button" className="bf-btn is-dark is-quiet" onClick={() => open(item)}><ClipboardCheck size={12} /> Ko‘rib chiqish</button>}
						</div></td>
					</tr>
				})}</tbody>
			</table>
			{shown.length === 0 && <div className="bf-empty">{filtering ? 'Bu filtr bo‘yicha so‘rov topilmadi.' : 'Bu bo‘limda so‘rov yo‘q.'}{filtering && <button type="button" className="bf-link" onClick={resetFilters}>Filtrni tozalash</button>}</div>}
		</div>
		<footer className="bf-tablefoot"><span>{shown.length} ta so‘rov</span><span>{shown.reduce((sum, item) => sum + countCopies(item.lines), 0)} dona kitob so‘ralgan</span></footer>

		{active && <Modal wide kicker={`${branchName(state, active.branchId).toUpperCase()} · ${fmtDate(active.createdAt).toUpperCase()}`} title={active.number} onClose={() => setOpenId(null)}>
			<div className="bf-detail">
				<RequestTrack steps={trackSteps(active, state, statusOf(active))} />
				{active.note && <p className="bf-note">Izoh: {active.note}</p>}
				<div className="bf-table-wrap">
					<table className="bf-data-table bf-matrix">
						<thead><tr><th>Kitob</th><th>Qolgan</th><th>Omborda</th><th>Yuborish</th><th>Tipografiyaga</th></tr></thead>
						<tbody>{left.map(line => {
							const have = stockOf(state, WAREHOUSE, line.bookId)
							return <tr key={line.bookId}>
								<td><BookCell state={state} bookId={line.bookId} /></td>
								<td>{line.quantity}</td>
								<td className={have < line.quantity ? 'bf-short' : undefined}>{have}</td>
								<td><input className="bf-cell-input" type="number" min={0} max={Math.min(line.quantity, have)} value={ship[line.bookId] ?? ''} placeholder="0" onChange={event => setShip({ ...ship, [line.bookId]: event.target.value })} aria-label="Yuboriladigan soni" /></td>
								<td><input className="bf-cell-input" type="number" min={0} value={print[line.bookId] ?? ''} placeholder="0" onChange={event => setPrint({ ...print, [line.bookId]: event.target.value })} aria-label="Tipografiyaga buyurtma soni" /></td>
							</tr>
						})}</tbody>
					</table>
				</div>
				{queuedPrint.length > 0 && <p className="bf-note">Tipografiyada: {queuedPrint.map(order => `${order.number} (${summarize(state, order.lines, 3)})`).join('; ')}. Kelgach shu yerdan yuborasiz.</p>}

				<label className="bf-field" style={{ maxWidth: 260 }}><span className="bf-field-label">Filial to‘lov muddati</span><input type="date" value={due} min={isoDate(now)} onChange={event => setDue(event.target.value)} /></label>
				<div className="bf-actions">
					<button type="button" className="bf-btn" disabled={shipLines.length === 0 || !due} onClick={async () => { if (await report(actions.shipRequest(active.id, shipLines, due), 'Kitoblar filialga yuborildi.')) setOpenId(null) }}><Send size={14} /> Omborda borini yuborish ({countCopies(shipLines)})</button>
					<button type="button" className="bf-btn is-ghost" disabled={printLines.length === 0} onClick={async () => { if (await report(actions.createPrintOrder(printLines, [active.id], `${branchName(state, active.branchId)} · ${active.number}`), 'Tipografiyaga buyurtma berildi.')) setOpenId(null) }}><Printer size={14} /> Tipografiyaga buyurtma ({countCopies(printLines)})</button>
				</div>
				<p className="bf-note">“Yuborish” omborda bor kitobni darhol jo‘natadi va filial qarziga yozadi. Yetmaganini tipografiyaga buyurtma bering: keyin yana shu so‘rovdan yuborasiz.</p>
			</div>
		</Modal>}
	</div>
}

function matchTabAction(status: RequestState) {
	return status === 'new' || status === 'partial'
}
