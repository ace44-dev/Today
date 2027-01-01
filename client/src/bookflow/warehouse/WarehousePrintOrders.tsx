import { useState, type FormEvent } from 'react'
import { CheckCircle2, Hourglass, Layers, PackageCheck, Plus, Printer, Search, Send } from 'lucide-react'

import { useBookflow } from '../useBookflow'
import { countCopies, formatSum, printShortageOf, stockOf } from '../selectors'
import { WAREHOUSE, type PrintOrder } from '../types'
import ReceiveModal from '../ReceiveModal'
import { LinesEditor, Modal, PageHead } from '../ui'
import { LineTabs, SortTh } from '../controls'
import { useSort } from '../hooks'
import { Status } from '../track'
import { printMeta } from '../trackSteps'
import { fmtDate, summarize, valuesToLines } from '../format'
import { hasText } from '../../lib/alphabetFold'

type Tab = 'all' | 'progress' | 'ready' | 'received'

const isReady = (order: PrintOrder) => order.status === 'delivered' && !order.receivedAt
const TABS: { key: Tab; label: string; icon: typeof Layers; match: (order: PrintOrder) => boolean }[] = [
	{ key: 'all', label: 'Hammasi', icon: Layers, match: () => true },
	{ key: 'progress', label: 'Jarayonda', icon: Printer, match: order => order.status !== 'delivered' },
	{ key: 'ready', label: 'Qabul kutilmoqda', icon: Hourglass, match: isReady },
	{ key: 'received', label: 'Qabul qilingan', icon: CheckCircle2, match: order => Boolean(order.receivedAt) },
]

export default function WarehousePrintOrders() {
	const { state, actions, report } = useBookflow()
	const [tab, setTab] = useState<Tab>('all')
	const [query, setQuery] = useState('')
	const [creating, setCreating] = useState(false)
	const [receiving, setReceiving] = useState<PrintOrder | null>(null)
	const [values, setValues] = useState<Record<string, string>>({})
	const [note, setNote] = useState('')
	const lines = valuesToLines(values)
	const priceOf = (bookId: string) => state.books.find(book => book.id === bookId)?.price ?? 0
	const estimate = lines.reduce((sum, line) => sum + line.quantity * priceOf(line.bookId), 0)
	const orderSum = (order: PrintOrder) => order.lines.reduce((sum, line) => sum + (order.receivedAt ? line.receivedQuantity ?? line.quantity : line.quantity) * (line.unitPrice ?? 0), 0)

	const needle = query.trim().toLowerCase()
	const matchTab = TABS.find(entry => entry.key === tab)!.match
	const filtered = state.printOrders.filter(order => matchTab(order) && (!needle || hasText(order.number, needle) || hasText(summarize(state, order.lines, 99), needle)))
	const { sorted: shown, sort, toggle } = useSort(filtered, {
		number: order => order.number,
		copies: order => countCopies(order.lines),
		sum: orderSum,
		date: order => new Date(order.createdAt).getTime(),
	}, { key: 'date', dir: 'desc' })

	async function submit(event: FormEvent) {
		event.preventDefault()
		if (await report(actions.createPrintOrder(lines, [], note), 'Naşriyotga buyurtma berildi.')) {
			setCreating(false)
			setValues({})
			setNote('')
		}
	}

	const waiting = state.printOrders.filter(isReady).length

	return <div className="bf-view">
		<PageHead icon={Printer} title="Naşriyotga buyurtmalar" sub={waiting > 0 ? `${waiting} ta buyurtma yetkazildi: omborga qabul qiling` : 'Omborda yetmagan kitoblar şu yerdan naşriyotga buyurtma qilinadi'}>
			<button type="button" className="bf-btn" onClick={() => setCreating(true)}><Plus size={14} /> Naşriyotga buyurtma</button>
		</PageHead>

		<LineTabs value={tab} onChange={setTab} tabs={TABS.map(entry => ({ key: entry.key, label: entry.label, icon: entry.icon, count: state.printOrders.filter(entry.match).length }))} />

		<div className="bf-toolbar">
			<label className="bf-search"><Search size={13} /><input type="search" placeholder="Raqam yoki kitob" value={query} onChange={event => setQuery(event.target.value)} aria-label="Qidiriş" /></label>
		</div>

		<div className="bf-table-wrap">
			<table className="bf-data-table is-dense">
				<thead><tr>
					<SortTh id="number" label="Buyurtma" sort={sort} onSort={toggle} />
					<th>Holat</th>
					<th>Kitoblar</th>
					<SortTh id="copies" label="Dona" sort={sort} onSort={toggle} className="is-num" />
					<SortTh id="sum" label="Summa" sort={sort} onSort={toggle} className="is-num" />
					<th>Manba</th>
					<SortTh id="date" label="Sana" sort={sort} onSort={toggle} />
					<th className="bf-col-act"><span className="bf-sr">Amallar</span></th>
				</tr></thead>
				<tbody>{shown.map(order => {
					const linked = state.requests.filter(request => order.requestIds.includes(request.id))
					const meta = printMeta(order)
					return <tr key={order.id}>
						<td><span className="bf-id">{order.number}</span></td>
						<td><Status tone={meta.tone} icon={meta.icon}>{meta.label}</Status>{printShortageOf(order) > 0 && <span className="bf-tag is-warn" title={order.receiveNote}>Kamomad {printShortageOf(order)}</span>}</td>
						<td className="bf-cell-books" title={summarize(state, order.lines, 10)}>{summarize(state, order.lines, 1)}</td>
						<td className="is-num"><b>{countCopies(order.lines)}</b></td>
						<td className="is-num bf-nowrap">{formatSum(orderSum(order))}</td>
						<td className="bf-cell-books" title={order.note}>{linked.length ? linked.map(request => request.number).join(', ') : 'Ombor uçun'}</td>
						<td className="bf-nowrap">{fmtDate(order.createdAt)}</td>
						<td className="bf-col-act"><div className="bf-row-actions">
							{isReady(order) && <button type="button" className="bf-btn is-dark is-quiet" onClick={() => setReceiving(order)}><PackageCheck size={12} /> Omborga qabul</button>}
						</div></td>
					</tr>
				})}</tbody>
			</table>
			{shown.length === 0 && <div className="bf-empty">{state.printOrders.length === 0 ? 'Hali naşriyotga buyurtma berilmagan.' : 'Bu bölimda buyurtma yöq.'}</div>}
		</div>
		<footer className="bf-tablefoot"><span>{shown.length} ta buyurtma</span><span>{shown.reduce((sum, order) => sum + countCopies(order.lines), 0)} dona kitob</span></footer>

		{creating && <Modal wide kicker="NAŞRIYOTGA" title="Omborga kitob buyurtma qiliş" onClose={() => setCreating(false)}>
			<form onSubmit={submit}>
				<LinesEditor state={state} values={values} onChange={setValues} hint={bookId => { const have = stockOf(state, WAREHOUSE, bookId); return { text: `Omborda: ${have} ta`, low: have < 10 } }} />
				<label className="bf-field"><span className="bf-field-label">Izoh <span className="bf-optional">(ixtiyoriy)</span></span><input value={note} onChange={event => setNote(event.target.value)} maxLength={120} /></label>
				<footer className="bf-modal-foot">
					<span className="bf-note">{countCopies(lines)} dona · taxminan {formatSum(estimate)} söm</span>
					<button type="button" className="bf-btn is-ghost" onClick={() => setCreating(false)}>Bekor qiliş</button>
					<button type="submit" className="bf-btn" disabled={lines.length === 0}><Send size={14} /> Buyurtma beriş</button>
				</footer>
			</form>
		</Modal>}
		{receiving && <ReceiveModal kind="print" source={receiving} onClose={() => setReceiving(null)} />}
	</div>
}
