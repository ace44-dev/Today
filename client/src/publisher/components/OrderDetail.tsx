import { ArrowRight, Check, Clock, Phone, Plus } from 'lucide-react'

import { Modal } from '../../bookflow/ui'
import { Status, Track } from '../../bookflow/track'
import { PayBar, PayStatus } from './PayStatus'
import { orderDue } from '../accounting'
import { NEXT_ACTION_LABEL, STATUS_LABEL, formatOrderDate, formatSum, isTerminal, orderCopies, orderTotal } from '../orderStatus'
import { STAGE_DEFS, STATUS_ICON, STATUS_TONE, stageSteps } from '../stages'
import type { Order } from '../types'

export default function OrderDetail({ order, now, term, onClose, onAdvance, onPay, canPay = true, canConfirm = true }: { order: Order; now: Date; term: number; onClose: () => void; onAdvance: (number: string) => void; onPay: () => void; canPay?: boolean; canConfirm?: boolean }) {
	return <Modal wide kicker={order.number} title={order.studentName} onClose={onClose}>
		<div className="bf-detail">
			<div className="pp-detail-meta">
				<span><small>Filial</small><b>{order.branch}</b></span>
				<span><small>Sana</small><b>{formatOrderDate(order.createdAt, now)}</b></span>
				<span><small>Telefon</small>{order.phone ? <a href={`tel:${order.phone.replace(/\s/g, '')}`}><Phone size={12} /> {order.phone}</a> : <b>—</b>}</span>
				<span><small>Holat</small><Status tone={STATUS_TONE[order.status]} icon={STATUS_ICON[order.status]}>{STATUS_LABEL[order.status]}</Status></span>
			</div>

			<div className="pp-detail-track">
				<Track defs={STAGE_DEFS} steps={stageSteps(order.status)} />
			</div>

			<div className="bf-table-wrap">
				<table className="bf-data-table is-dense">
					<thead><tr><th>Kitob</th><th className="is-num">Narx</th><th className="is-num">Nusxa</th><th className="is-num">Summa</th></tr></thead>
					<tbody>{order.lines.map(line => <tr key={line.bookId}>
						<td><b>{line.title}</b></td>
						<td className="is-num">{formatSum(line.unitPrice)}</td>
						<td className="is-num">{line.quantity}</td>
						<td className="is-num"><b>{formatSum(line.unitPrice * line.quantity)}</b></td>
					</tr>)}</tbody>
					<tfoot><tr><td colSpan={2}>Jami</td><td className="is-num">{orderCopies(order)}</td><td className="is-num">{formatSum(orderTotal(order))} so‘m</td></tr></tfoot>
				</table>
			</div>

			<div className="pp-paybox">
				<div><small>To‘lov</small><PayBar order={order} now={now} term={term} /></div>
				<div><small>Qoldiq</small><b className={orderDue(order) > 0 ? 'pp-due' : 'pp-plus'}>{orderDue(order) > 0 ? `${formatSum(orderDue(order))} so‘m` : 'Qarz yo‘q'}</b></div>
				<PayStatus order={order} now={now} term={term} />
				{canPay && orderDue(order) > 0 && <button type="button" className="bf-btn is-dark is-quiet" onClick={onPay}><Plus size={12} /> To‘lov kiritish</button>}
			</div>

			{order.note && <p className="pp-note"><small>Izoh</small>{order.note}</p>}

			<footer className="bf-modal-foot">
				{isTerminal(order.status) ? <span className="bf-note pp-done"><Check size={14} /> Buyurtma yetkazib berilgan</span> : order.status === 'delivering' && !canConfirm ? <span className="bf-note pp-wait"><Clock size={14} /> Markaz qabul qilganda yetkazilgan deb belgilanadi</span> : <button type="button" className="bf-btn" onClick={() => onAdvance(order.number)}>{NEXT_ACTION_LABEL[order.status]} <ArrowRight size={14} /></button>}
				<button type="button" className="bf-btn is-ghost" onClick={onClose}>Yopish</button>
			</footer>
		</div>
	</Modal>
}
