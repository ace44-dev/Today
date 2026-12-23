import { useCallback, useEffect, useState } from 'react';
import { haptic } from '../mobile/telegramChrome';
import { hrLeaveBalance, hrLeaveCancel, hrLeaveCreate, hrLeaves, type HrLeave, type HrLeaveBalance, type HrLeaveKind } from './hrApi';

const KINDS: Array<{ value: HrLeaveKind; label: string }> = [
  { value: 'vacation', label: 'Yillik ta’til' },
  { value: 'sick', label: 'Kasallik' },
  { value: 'day_off', label: 'Dam olish kuni' },
  { value: 'unpaid', label: 'Haqsiz' },
];
const STATUS: Record<HrLeave['status'], string> = { pending: 'Kutilmoqda', approved: 'Tasdiqlandi', rejected: 'Rad etildi', cancelled: 'Bekor qilindi' };
const fmt = (date: string) => date.split('-').reverse().join('.');

/** Xodim: ta'til so'rovi, qoldiq va tarix. */
export default function LeaveTab({ token, today }: { token: string; today: string }) {
  const [list, setList] = useState<HrLeave[]>([]);
  const [balance, setBalance] = useState<HrLeaveBalance | null>(null);
  const [kind, setKind] = useState<HrLeaveKind>('vacation');
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [leaves, bal] = await Promise.all([hrLeaves(token), hrLeaveBalance(token)]);
      setList(leaves); setBalance(bal);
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
