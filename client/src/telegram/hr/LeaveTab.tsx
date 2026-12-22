import { useCallback, useEffect, useState } from 'react';
import { haptic } from '../mobile/telegramChrome';
import { hrLeaveBalance, hrLeaveCancel, hrLeaveCreate, hrLeaves, hrPayslip, type HrLeave, type HrLeaveBalance, type HrLeaveKind, type HrPayslip } from './hrApi';
import { monthTitle } from './hrTime';

const KINDS: Array<{ value: HrLeaveKind; label: string }> = [
  { value: 'vacation', label: 'Yillik ta’til' },
  { value: 'sick', label: 'Kasallik' },
  { value: 'day_off', label: 'Dam olish kuni' },
  { value: 'unpaid', label: 'Haqsiz' },
];
const STATUS: Record<HrLeave['status'], string> = { pending: 'Kutilmoqda', approved: 'Tasdiqlandi', rejected: 'Rad etildi', cancelled: 'Bekor qilindi' };
const som = (value: number) => `${new Intl.NumberFormat('uz-UZ').format(value)} söm`;
const fmt = (date: string) => date.split('-').reverse().join('.');

/** Xodim: ta'til so'rovi va oxirgi tasdiqlangan oylik varaqasi. */
export default function LeaveTab({ token, today }: { token: string; today: string }) {
  const [list, setList] = useState<HrLeave[]>([]);
  const [slip, setSlip] = useState<HrPayslip>(null);
  const [balance, setBalance] = useState<HrLeaveBalance | null>(null);
  const [kind, setKind] = useState<HrLeaveKind>('vacation');
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [leaves, payslip, bal] = await Promise.all([hrLeaves(token), hrPayslip(token), hrLeaveBalance(token)]);
      setList(leaves); setSlip(payslip); setBalance(bal);
    } catch (e) { setError((e as Error).message); }
  }, [token]);
  useEffect(() => { void load(); }, [load]);

  const send = async () => {
    setBusy(true); setError('');
    try {
      await hrLeaveCreate(token, { kind, dateFrom: from, dateTo: to, reason: reason.trim() || undefined });
      haptic.tap(); setReason(''); await load();
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };
  const cancel = async (id: number) => {
    try { await hrLeaveCancel(token, id); await load(); } catch (e) { setError((e as Error).message); }
  };

  return (
    <section className="hr-leave">
      {slip && (
        <div className="hr-slip">
          <p className="hr-sub">{monthTitle(slip.month)} oyligi · {slip.status === 'paid' ? 'To‘langan' : 'Tasdiqlangan'}</p>
          <p className="hr-slip-net">{som(slip.net)}</p>
          <dl className="hr-slip-rows">
            <div><dt>Oylik</dt><dd>{som(slip.base)}</dd></div>
            <div><dt>Ishlagan kunlar</dt><dd>{slip.presentDays}/{slip.plannedDays}</dd></div>
            {slip.absentDeduction > 0 && <div><dt>Kelmagan {slip.absentDays} kun</dt><dd>− {som(slip.absentDeduction)}</dd></div>}
            {slip.unpaidDeduction > 0 && <div><dt>Haqsiz ta’til</dt><dd>− {som(slip.unpaidDeduction)}</dd></div>}
            {slip.lateDeduction > 0 && <div><dt>Kech qolish {slip.lateMin} daq</dt><dd>− {som(slip.lateDeduction)}</dd></div>}
            {slip.probationDeduction > 0 && <div><dt>Sinov muddatida olingan</dt><dd>− {som(slip.probationDeduction)}</dd></div>}
            {slip.adjustmentsTotal !== 0 && <div><dt>Mukofot va jarimalar</dt><dd>{slip.adjustmentsTotal > 0 ? '+' : '−'} {som(Math.abs(slip.adjustmentsTotal))}</dd></div>}
          </dl>
        </div>
      )}

      {balance && balance.quota !== null && (
        <div className="hr-balance" role="status">
          <p className="hr-balance-main"><b>{balance.remaining}</b> kun qoldi <span>({balance.year}-yil, {balance.quota} kundan)</span></p>
          <p className="hr-sub">{balance.used} kun ishlatilgan{balance.pending > 0 ? ` · ${balance.pending} kun kutilmoqda` : ''}</p>
        </div>
      )}

      <h2 className="hr-leave-title">Ta’til so‘rash</h2>
      <div className="hr-kinds" role="group" aria-label="Ta’til turi">
        {KINDS.map((k) => (
          <button key={k.value} type="button" className={kind === k.value ? 'on' : ''} onClick={() => setKind(k.value)}>{k.label}</button>
        ))}
      </div>
      <div className="hr-dates">
        <label>Dan<input type="date" value={from} min={today} onChange={(e) => { setFrom(e.target.value); if (e.target.value > to) setTo(e.target.value); }} /></label>
        <label>Gacha<input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} /></label>
      </div>
      <input className="hr-reason" placeholder="Sabab (ixtiyoriy)" maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} aria-label="Sabab" />
      {error && <p className="hr-error">{error}</p>}
      <button type="button" className="hr-go in compact" disabled={busy || !from || !to} onClick={() => void send()}>{busy ? 'Yuborilmoqda…' : 'So‘rov yuborish'}</button>

      <h2 className="hr-leave-title">So‘rovlarim</h2>
      <ul className="hr-leave-list">
        {list.map((l) => (
          <li key={l.id}>
            <span className="t">{KINDS.find((k) => k.value === l.kind)?.label} · {fmt(l.dateFrom)} – {fmt(l.dateTo)}</span>
            <span className={`s ${l.status}`}>{STATUS[l.status]}</span>
            {l.decisionNote && <span className="n">{l.decisionNote}</span>}
            {l.status === 'pending' && <button type="button" className="hr-ghost" onClick={() => void cancel(l.id)}>Bekor qilish</button>}
          </li>
        ))}
        {list.length === 0 && <li className="empty">Hali so‘rov yöq.</li>}
      </ul>
    </section>
  );
}
