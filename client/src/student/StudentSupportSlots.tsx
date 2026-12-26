import { useCallback, useEffect, useMemo, useState } from 'react';
import { ConfirmSheet, Notice, Section, Sheet } from '../telegram/mobile/ui';
import { haptic } from '../telegram/mobile/telegramChrome';
import { bookSupportSlot, cancelSupportSlot, getSupportSlots, type SupportSlotsView } from './studentApi';

const WEEKDAY = ['Yakşanba', 'Duşanba', 'Seşanba', 'Çorşanba', 'Payşanba', 'Juma', 'Şanba'];
const dayLabel = (iso: string) => {
  const d = new Date(`${iso}T00:00:00`);
  return `${WEEKDAY[d.getDay()]}, ${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}`;
};
const hourLabel = (h: number) => `${String(h).padStart(2, '0')}:00–${String(h + 1).padStart(2, '0')}:00`;

/** O'quvchi: support o'qituvchining bo'sh 1 soatlik vaqtiga yozilish. */
export default function StudentSupportSlots() {
  const [view, setView] = useState<SupportSlotsView | null>(null);
  const [error, setError] = useState('');
  const [picking, setPicking] = useState(false);
  const [cancel, setCancel] = useState<number | null>(null);

  const load = useCallback(() => { getSupportSlots().then((v) => { setView(v); setError(''); }).catch((e: Error) => setError(e.message)); }, []);
  useEffect(load, [load]);

  if (!error && (!view || (view.supports.length === 0 && view.mine.length === 0))) return null;
  const full = !!view && view.mine.length >= view.maxBookings;
  return (
    <Section title="Support vaqti" aside={view && !full && view.supports.length > 0 ? <button type="button" className="m-link" onClick={() => setPicking(true)}>Yozilish</button> : undefined}>
      {error && <Notice tone="error">{error}</Notice>}
      {view?.mine.length === 0 && <p className="st-sp-empty">Mavzu tuşunarsiz bölsa, support o'qituvçi bilan alohida mashğulotga yoziling.</p>}
      {view?.mine.map((b) => (
        <div key={b.id} className="st-sp-mine">
          <span><b>{dayLabel(b.date)} · {hourLabel(b.hour)}</b><small>{b.supportName}</small></span>
          <button type="button" className="m-link is-danger" onClick={() => setCancel(b.id)}>Bekor qiliş</button>
        </div>
      ))}
      {full && <small className="st-sp-note">Oldindan köpi bilan {view?.maxBookings} ta vaqtga yozilsa böladi.</small>}
      {picking && view && <PickSheet view={view} onClose={(done) => { setPicking(false); if (done) load(); }} />}
      {cancel !== null && <ConfirmSheet title="Yozuvni bekor qilasizmi?" text="Bu vaqt boşqa öquvçilarga oçiladi." confirmLabel="Bekor qiliş" danger
        onCancel={() => setCancel(null)}
        onConfirm={() => { const id = cancel; setCancel(null); cancelSupportSlot(id).then(load).catch((e: Error) => setError(e.message)); }} />}
    </Section>
  );
}

function PickSheet({ view, onClose }: { view: SupportSlotsView; onClose: (done: boolean) => void }) {
  const [supportId, setSupportId] = useState(view.supports[0]?.userId ?? 0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const support = view.supports.find((s) => s.userId === supportId);
  const days = useMemo(() => {
    const map = new Map<string, Array<{ hour: number; free: number }>>();
    support?.slots.forEach((s) => map.set(s.date, [...(map.get(s.date) ?? []), { hour: s.hour, free: s.free }]));
    return [...map.entries()];
  }, [support]);

  const book = async (date: string, hour: number) => {
    setBusy(true); setError('');
    try { await bookSupportSlot(supportId, date, hour); haptic.success(); onClose(true); }
    catch (e) { setError((e as Error).message); haptic.error(); } finally { setBusy(false); }
  };

  return (
    <Sheet title="Support vaqtini tanlang" subtitle={`Bir soatda köpi bilan ${view.capacity} öquvçi`} onClose={() => onClose(false)}>
      {error && <Notice tone="error">{error}</Notice>}
      {view.supports.length > 1 && (
        <div className="st-sp-who" role="tablist">
          {view.supports.map((s) => <button key={s.userId} type="button" role="tab" aria-selected={s.userId === supportId}
            className={`st-fb-choice ${s.userId === supportId ? 'is-on' : ''}`} onClick={() => setSupportId(s.userId)}>{s.name}</button>)}
        </div>
      )}
      {days.map(([date, slots]) => (
        <div key={date} className="st-sp-day">
          <b>{dayLabel(date)}</b>
          <div className="st-sp-slots">
            {slots.map((s) => (
              <button key={s.hour} type="button" className="st-sp-slot" disabled={busy || s.free === 0} onClick={() => void book(date, s.hour)}>
                {hourLabel(s.hour)}<small>{s.free === 0 ? 'töldi' : `${s.free} ta joy`}</small>
              </button>
            ))}
          </div>
        </div>
      ))}
    </Sheet>
  );
}
