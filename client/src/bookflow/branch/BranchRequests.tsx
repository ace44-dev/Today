import { useState, type FormEvent } from 'react'
import { AlertTriangle, CalendarDays, ChevronDown, ClipboardList, CheckCircle2, Columns3, Eye, Layers, PackageCheck, Plus, Search, Send, XCircle } from 'lucide-react'

import { useBookflow } from '../useBookflow'
import { countCopies, outstandingLines, REQUEST_STATE_LABEL, requestState, shippedQuantity, shortageOf, stockOf } from '../selectors'
import ReceiveModal from '../ReceiveModal'
import type { BookRequest, RequestState, Shipment } from '../types'
import { BookCell, LinesEditor, Modal, PageHead } from '../ui'
import { LineTabs, MultiSelect, RowMenu, SortTh } from '../controls'
import { useSort, useStoredSet } from '../hooks'
import { RequestTrack, StatusPill } from '../track'
import { REQUEST_ICON, REQUEST_STATUS_TONE, trackSteps } from '../trackSteps'
import { fmtDate, fmtDateTime, summarize, valuesToLines } from '../format'

type Tab = 'active' | 'closed' | 'all'
type Period = 'all' | '7' | '30' | '90'

const STATUSES: RequestState[] = ['new', 'ordered', 'partial', 'shipped', 'closed', 'cancelled']
const COLUMNS = [
	{ value: 'track', label: 'Jarayon' },
	{ value: 'status', label: 'Holat' },
	{ value: 'books', label: 'Kitoblar' },
	{ value: 'progress', label: 'Yuborilgan' },
	{ value: 'date', label: 'Sana' },
]
/** Yuborilmagan so'rov shu kundan oshsa "Kechikdi" belgisi chiqadi. */
const LATE_DAYS = 3
const DAY = 86_400_000

export default function BranchRequests() {
	const { state, branchId, actions, report, now } = useBookflow()
	const [tab, setTab] = useState<Tab>('all')
	const [query, setQuery] = useState('')
	const [period, setPeriod] = useState<Period>('all')
	const [statuses, setStatuses] = useState<string[]>(STATUSES)
	const [columns, setColumns] = useStoredSet('bf.columns.requests', COLUMNS.map(item => item.value))
	const [creating, setCreating] = useState(false)
	const [values, setValues] = useState<Record<string, string>>({})
	const [note, setNote] = useState('')
	const [detail, setDetail] = useState<BookRequest | null>(null)
	const [receiving, setReceiving] = useState<Shipment | null>(null)

	const mine = state.requests.filter(item => item.branchId === branchId)
	const stateOf = (item: BookRequest) => requestState(item, state)
	const isActive = (item: BookRequest) => !['closed', 'cancelled'].includes(stateOf(item))
	const matchTab = (item: BookRequest, key: Tab) => (key === 'all' ? true : key === 'active' ? isActive(item) : !isActive(item))
	const sentOf = (item: BookRequest) => item.lines.reduce((sum, line) => sum + Math.min(shippedQuantity(item, state.shipments, line.bookId), line.quantity), 0)
	const isLate = (item: BookRequest) => ['new', 'ordered', 'partial'].includes(stateOf(item)) && (now.getTime() - new Date(item.createdAt).getTime()) / DAY >= LATE_DAYS

	const needle = query.trim().toLowerCase()
	const since = period === 'all' ? 0 : now.getTime() - Number(period) * DAY
	const filtered = mine.filter(item => matchTab(item, tab)
		&& statuses.includes(stateOf(item))
		&& new Date(item.createdAt).getTime() >= since
		&& (!needle || item.number.toLowerCase().includes(needle) || summarize(state, item.lines, 99).toLowerCase().includes(needle)))
	const { sorted: shown, sort, toggle } = useSort(filtered, {
		number: item => item.number,
		status: item => STATUSES.indexOf(stateOf(item)),
		progress: item => sentOf(item) / Math.max(countCopies(item.lines), 1),
		date: item => new Date(item.createdAt).getTime(),
	}, { key: 'date', dir: 'desc' })

	const lines = valuesToLines(values)
	const show = (key: string) => columns.includes(key)
	const statusOptions = STATUSES.map(key => ({ value: key, label: REQUEST_STATE_LABEL[key], icon: REQUEST_ICON[key], tone: REQUEST_STATUS_TONE[key], count: mine.filter(item => stateOf(item) === key).length }))
	const lateCount = mine.filter(isLate).length

	async function submit(event: FormEvent) {
		event.preventDefault()
		if (await report(actions.createRequest(branchId, lines, note), 'So‘rov ombor mudiriga yuborildi.')) {
			setCreating(false)
			setValues({})
			setNote('')
		}
	}

	function resetFilters() {
		setQuery('')
		setPeriod('all')
		setStatuses(STATUSES)
		setTab('all')
	}
	const filtering = query !== '' || period !== 'all' || statuses.length !== STATUSES.length

	return <div className="bf-view">
		<PageHead icon={ClipboardList} title="Kitob so‘rovlari" sub={lateCount > 0 ? `${lateCount} ta so‘rov ${LATE_DAYS} kundan beri javob kutmoqda` : undefined}>
			<button type="button" className="bf-btn" onClick={() => setCreating(true)}><Plus size={14} /> Yangi so‘rov</button>
		</PageHead>

		<LineTabs value={tab} onChange={setTab} tabs={[
			{ key: 'all', label: 'Hammasi', icon: Layers, count: mine.length },
			{ key: 'active', label: 'Faol', icon: PackageCheck, count: mine.filter(item => matchTab(item, 'active')).length },
			{ key: 'closed', label: 'Yopilgan', icon: CheckCircle2, count: mine.filter(item => matchTab(item, 'closed')).length },
		]} />

		<div className="bf-toolbar">
			<label className="bf-search"><Search size={13} /><input type="search" placeholder="Raqam yoki kitob" value={query} onChange={event => setQuery(event.target.value)} aria-label="Qidirish" /></label>
			<label className="bf-ctl is-dark"><CalendarDays size={13} />
				<select value={period} onChange={event => setPeriod(event.target.value as Period)} aria-label="Davr">
					<option value="all">Barcha vaqt</option><option value="7">So‘nggi 7 kun</option><option value="30">So‘nggi 30 kun</option><option value="90">So‘nggi 90 kun</option>
				</select><ChevronDown size={13} />
			</label>
			<MultiSelect label={statuses.length === STATUSES.length ? 'Barcha holatlar' : `${statuses.length} ta holat`} options={statusOptions} selected={statuses} onChange={setStatuses} />
			{filtering && <button type="button" className="bf-link" onClick={resetFilters}>Tozalash</button>}
			<span className="bf-grow" />
			<MultiSelect icon={Columns3} label="Ustunlar" options={COLUMNS} selected={columns} onChange={setColumns} />
		</div>

		<div className="bf-table-wrap">
			<table className="bf-data-table">
				<thead><tr>
					<SortTh id="number" label="So‘rov" sort={sort} onSort={toggle} />
					{show('track') && <th>Jarayon</th>}
					{show('status') && <SortTh id="status" label="Holat" sort={sort} onSort={toggle} />}
					{show('books') && <th>Kitoblar</th>}
					{show('progress') && <SortTh id="progress" label="Yuborilgan" sort={sort} onSort={toggle} />}
					{show('date') && <SortTh id="date" label="Sana" sort={sort} onSort={toggle} />}
					<th className="bf-col-act"><span className="bf-sr">Amallar</span></th>
				</tr></thead>
				<tbody>{shown.map(item => {
					const status = stateOf(item)
					const requested = countCopies(item.lines)
					const sent = sentOf(item)
					const incoming = state.shipments.filter(ship => ship.requestId === item.id && !ship.receivedAt)
					const receive = (id: string) => setReceiving(state.shipments.find(ship => ship.id === id) ?? null)
					return <tr key={item.id} className={status === 'cancelled' ? 'is-muted' : undefined}>
						<td><button type="button" className="bf-id" onClick={() => setDetail(item)}>{item.number}</button></td>
						{show('track') && <td><RequestTrack steps={trackSteps(item, state, status)} /></td>}
						{show('status') && <td><StatusPill status={status} /></td>}
						{show('books') && <td className="bf-cell-books" title={summarize(state, item.lines, 10)}>{summarize(state, item.lines, 2)}</td>}
						{show('progress') && <td><div className="bf-progress" title={`${sent} / ${requested} dona yuborilgan`}><span><i style={{ width: `${Math.min(100, (sent / Math.max(requested, 1)) * 100)}%` }} /></span><small>{sent}/{requested}</small></div></td>}
						{show('date') && <td className="bf-nowrap">{fmtDate(item.createdAt)}{isLate(item) && <span className="bf-tag is-warn"><AlertTriangle size={10} />Kechikdi</span>}</td>}
						<td className="bf-col-act"><div className="bf-row-actions">
							{incoming.length > 0 && <button type="button" className="bf-btn is-dark is-quiet" onClick={() => receive(incoming[0].id)}><PackageCheck size={12} /> Qabul qildim</button>}
							<RowMenu items={[
								{ label: 'Batafsil', icon: Eye, onClick: () => setDetail(item) },
								...incoming.slice(1).map(ship => ({ label: `${ship.number} qabul`, icon: PackageCheck, onClick: () => receive(ship.id) })),
								...(status === 'new' ? [{ label: 'Bekor qilish', icon: XCircle, danger: true, onClick: () => report(actions.cancelRequest(item.id), 'So‘rov bekor qilindi.') }] : []),
							]} />
						</div></td>
					</tr>
				})}</tbody>
			</table>
			{shown.length === 0 && <div className="bf-empty">{filtering || tab !== 'all' ? 'Bu filtr bo‘yicha so‘rov topilmadi.' : 'Hali so‘rov yuborilmagan.'}{filtering && <button type="button" className="bf-link" onClick={resetFilters}>Filtrni tozalash</button>}</div>}
		</div>
		<footer className="bf-tablefoot"><span>{shown.length} ta so‘rov</span><span>{shown.reduce((sum, item) => sum + countCopies(item.lines), 0)} dona kitob so‘ralgan</span></footer>

		{creating && <Modal wide kicker="OMBOR MUDIRIGA" title="Yangi kitob so‘rovi" onClose={() => setCreating(false)}>
			<form onSubmit={submit}>
				<LinesEditor state={state} values={values} onChange={setValues} hint={bookId => ({ text: `Filialda: ${stockOf(state, branchId, bookId)} ta` })} />
				<label className="bf-field"><span className="bf-field-label">Izoh <span className="bf-optional">(ixtiyoriy)</span></span><textarea value={note} onChange={event => setNote(event.target.value)} maxLength={160} placeholder="Masalan, yangi guruhlar uchun" /></label>
				<footer className="bf-modal-foot">
					<span className="bf-note">{lines.length === 0 ? 'Kamida bitta kitob tanlab, sonini kiriting' : `${lines.length} xil kitob · ${countCopies(lines)} dona`}</span>
					<button type="button" className="bf-btn is-ghost" onClick={() => setCreating(false)}>Bekor qilish</button>
					<button type="submit" className="bf-btn" disabled={lines.length === 0}><Send size={14} /> So‘rovni yuborish</button>
				</footer>
			</form>
		</Modal>}

		{detail && <Modal wide kicker={fmtDate(detail.createdAt).toUpperCase()} title={detail.number} onClose={() => setDetail(null)}>
			<div className="bf-detail">
				<RequestTrack steps={trackSteps(detail, state, stateOf(detail))} />
				<table className="bf-data-table"><thead><tr><th>Kitob</th><th>So‘raldi</th><th>Yuborildi</th><th>Qoldi</th></tr></thead><tbody>
					{detail.lines.map(line => {
						const sent = shippedQuantity(detail, state.shipments, line.bookId)
						return <tr key={line.bookId}><td><BookCell state={state} bookId={line.bookId} /></td><td>{line.quantity}</td><td>{sent}</td><td>{Math.max(line.quantity - sent, 0)}</td></tr>
					})}
				</tbody></table>
				<ul className="bf-timeline">
					<li><strong>So‘rov yuborildi</strong><small>{fmtDateTime(detail.createdAt)}</small></li>
					{state.printOrders.filter(order => detail.printOrderIds.includes(order.id)).map(order => <li key={order.id}><strong>Tipografiyaga buyurtma: {order.number}</strong><small>{summarize(state, order.lines)}{order.receivedAt ? ' · omborga keldi' : ''}</small></li>)}
					{state.shipments.filter(ship => ship.requestId === detail.id).map(ship => <li key={ship.id}><strong>{ship.number} yuborildi</strong><small>{summarize(state, ship.lines)} · {fmtDateTime(ship.shippedAt)}{ship.receivedAt ? ` · qabul qilindi ${fmtDateTime(ship.receivedAt)}` : ' · qabul kutilmoqda'}{shortageOf(ship) > 0 ? ` · kamomad ${shortageOf(ship)} dona${ship.receiveNote ? ` (${ship.receiveNote})` : ''}` : ''}</small></li>)}
				</ul>
				{outstandingLines(detail, state.shipments).length > 0 && !detail.cancelled && <p className="bf-note">Yuborilmagan qism ombor mudirida: kitob kelishi bilan yuboriladi.</p>}
			</div>
		</Modal>}
		{receiving && <ReceiveModal kind="shipment" source={receiving} onClose={() => setReceiving(null)} />}
	</div>
}
