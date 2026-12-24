import { useCallback, useEffect, useState } from 'react';
import { haptic } from '../mobile/telegramChrome';
import { hrLeaveBalance, hrLeaveCancel, hrLeaveCreate, hrLeaves, type HrLeave, type HrLeaveBalance, type HrLeaveKind } from './hrApi';

const KINDS: Array<{ value: HrLeaveKind; label: string }> = [
  { value: 'early_leave', label: 'Erta ketiş' },
  { value: 'late_arrival', label: 'Kech keliş' },
  { value: 'vacation', label: 'Yillik ta’til' },
  { value: 'sick', label: 'Kasallik' },
  { value: 'day_off', label: 'Dam olish kuni' },
  { value: 'unpaid', label: 'Haqsiz' },
];
const isTimeKind = (kind: HrLeaveKind) => kind === 'early_leave' || kind === 'late_arrival';
/** Kutilayotgan so'rov holati: avval menejer, keyin HR. */
const statusText = (l: HrLeave) => {
  if (l.status !== 'pending') return { approved: 'Tasdiqlandi', rejected: 'Rad etildi', cancelled: 'Bekor qilindi', pending: '' }[l.status];
  return l.managerStatus === 'approved' ? 'Menejer tasdiqladi, HR qarorini kutmoqda' : 'Menejer qarorini kutmoqda';
};
const fmt = (date: string) => date.split('-').reverse().join('.');

/** Xodim: ta'til so'rovi, qoldiq va tarix. */
export default function LeaveTab({ token, today }: { token: string; today: string }) {
  const [list, setList] = useState<HrLeave[]>([]);
  const [balance, setBalance] = useState<HrLeaveBalance | null>(null);
  const [kind, setKind] = useState<HrLeaveKind>('vacation');
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);
  const [reason, setReason] = useState('');
  const [time, setTime] = useState('');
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
      const timed = isTimeKind(kind);
      await hrLeaveCreate(token, { kind, dateFrom: from, dateTo: timed ? from : to, reason: reason.trim() || undefined, timeAt: timed ? time : undefined });
      haptic.tap(); setReason(''); setTime(''); await load();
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

      <h2 className="hr-leave-title">Ta’til yoki ruxsat so‘rash</h2>
      <p className="hr-sub">Avval filial menejeri, keyin HR tasdiqlaydi. Ruxsat bilan erta ketsangiz yoki kech kelsangiz asosiy jarima olinmaydi.</p>
      <div className="hr-kinds" role="group" aria-label="So‘rov turi">
        {KINDS.map((k) => (
          <button key={k.value} type="button" className={kind === k.value ? 'on' : ''} onClick={() => setKind(k.value)}>{k.label}</button>
        ))}
      </div>
      {isTimeKind(kind) ? (
        <div className="hr-dates">
          <label>Kun<input type="date" value={from} min={today} onChange={(e) => { setFrom(e.target.value); setTo(e.target.value); }} /></label>
          <label>{kind === 'early_leave' ? 'Soat nechada ketasiz' : 'Soat nechada kelasiz'}<input type="time" step={300} value={time} onChange={(e) => setTime(e.target.value)} /></label>
        </div>
      ) : (
        <div className="hr-dates">
          <label>Dan<input type="date" value={from} min={today} onChange={(e) => { setFrom(e.target.value); if (e.target.value > to) setTo(e.target.value); }} /></label>
          <label>Gacha<input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} /></label>
        </div>
      )}
      <input className="hr-reason" placeholder="Sabab (ixtiyoriy)" maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} aria-label="Sabab" />
      {error && <p className="hr-error">{error}</p>}
      <button type="button" className="hr-go in compact" disabled={busy || !from || !to || (isTimeKind(kind) && !time)} onClick={() => void send()}>{busy ? 'Yuborilmoqda…' : 'So‘rov yuborish'}</button>

      <h2 className="hr-leave-title">So‘rovlarim</h2>
      <ul className="hr-leave-list">
        {list.map((l) => (
          <li key={l.id}>
            <span className="t">{KINDS.find((k) => k.value === l.kind)?.label} · {isTimeKind(l.kind) ? `${fmt(l.dateFrom)}, soat ${l.timeAt ?? '—'}` : `${fmt(l.dateFrom)} – ${fmt(l.dateTo)}`}</span>
            <span className={`s ${l.status}`}>{statusText(l)}</span>
            {l.managerNote && <span className="n">Menejer: {l.managerNote}</span>}
            {l.decisionNote && <span className="n">{l.decisionNote}</span>}
            {l.status === 'pending' && <button type="button" className="hr-ghost" onClick={() => void cancel(l.id)}>Bekor qilish</button>}
          </li>
        ))}
        {list.length === 0 && <li className="empty">Hali so‘rov yöq.</li>}
      </ul>
    </section>
  );
}
