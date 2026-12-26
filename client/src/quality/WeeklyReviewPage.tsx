import { useCallback, useEffect, useState } from 'react';
import { ClipboardList } from 'lucide-react';
import { ErrorNote } from '../admin/studentUi';
import { Badge, EmptyState, PageHeader, inputClass, primaryButton } from '../admin/ui';
import { getMyWeeklyReviews, saveWeeklyReview, type ScoreKey, type WeeklyRow, type WeeklyView } from '../services/qualityApi';

const FIELDS: Array<{ key: ScoreKey; label: string }> = [
  { key: 'behaviour', label: 'Xulq' }, { key: 'homework', label: 'Uy vazifasi' },
  { key: 'understanding', label: 'Tuşuniş' }, { key: 'memorization', label: 'Yodlaş' },
];
const day = (iso: string) => { const [y, m, d] = iso.split('-'); return `${d}.${m}.${y}`; };

/**
 * O'qituvchi va support: haftada bir marta har o'quvchisi haqida qisqa so'rovnoma (1–5). Hafta tugaguncha to'ldiriladi;
 * to'ldirilmagan har o'quvchi uchun o'qituvchi (support) oyligidan jarima ayriladi. Past baholar bo'yicha AI "Vazifalar"ga topshiriq tushiradi.
 */
export default function WeeklyReviewPage() {
  const [view, setView] = useState<WeeklyView | null>(null);
  const [error, setError] = useState('');
  const load = useCallback(() => { getMyWeeklyReviews().then(setView).catch((e: Error) => setError(e.message)); }, []);
  useEffect(load, [load]);

  const done = view?.rows.filter((r) => r.submittedAt).length ?? 0;
  return (
    <div className="space-y-4">
      <PageHeader icon={<ClipboardList size={20} />} title="Haftalik sörovnoma"
        description={view ? `${day(view.weekStart)} – ${day(view.weekEnd)} · ${done} / ${view.rows.length} töldirildi. Keyingi seşanba oxirigaça töldiring, aks holda töldirilmagan har öquvçi uçun sizning oyligingizdan jarima ayriladi.` : undefined} />
      <ErrorNote message={error} />
      {view && view.missedThisMonth > 0 && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">Bu oy {view.missedThisMonth} ta öquvçi uçun sörovnoma töldirilmagan.</p>}
      {view && view.rows.length === 0 && <EmptyState icon={<ClipboardList size={20} />} title="Bu hafta öquvçi yöq" text="Guruhingizda faol öquvçi yoki shu hafta support mashğuloti bölsa, shu yerda çiqadi." />}
      <ul className="space-y-2">
        {view?.graceWeek && view.rows.some((r) => r.weekStart === view.graceWeek) && (
          <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800">Ötgan hafta ({day(view.graceWeek)} dan) töldirilmaganlar: bugun yoki ertaga töldiring, keyin sizga jarima yoziladi.</p>
        )}
        {view?.rows.map((row) => <ReviewRow key={row.id} row={row} onSaved={load} past={row.weekStart !== view.weekStart} />)}
      </ul>
    </div>
  );
}

function ReviewRow({ row, onSaved, past }: { row: WeeklyRow; onSaved: () => void; past: boolean }) {
  const [scores, setScores] = useState<Record<ScoreKey, number | null>>({
    behaviour: row.behaviour, homework: row.homework, understanding: row.understanding, memorization: row.memorization,
  });
  const [note, setNote] = useState(row.note ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const ready = FIELDS.every((f) => scores[f.key]);

  const save = async () => {
    setBusy(true); setError('');
    try { await saveWeeklyReview(row.id, { ...(scores as Record<ScoreKey, number>), note }); onSaved(); }
    catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };

  return (
    <li className="rounded-2xl border border-gray-200 bg-white p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span><b className="text-gray-900">{row.studentName}</b> <span className="text-sm text-gray-500">{row.groupName ?? ''}{row.role === 'support' ? ' · support' : ''}</span>{past && <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-800">Ötgan hafta</span>}</span>
        {row.submittedAt ? <Badge className="bg-green-100 text-green-800">Töldirildi</Badge> : <Badge className="bg-amber-100 text-amber-800">Kutilmoqda</Badge>}
      </div>
      <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {FIELDS.map((f) => (
          <div key={f.key} className="flex items-center justify-between gap-2 rounded-xl bg-gray-50 px-2 py-1.5">
            <span className="text-sm text-gray-700">{f.label}</span>
            <span className="flex gap-1" role="radiogroup" aria-label={`${row.studentName}: ${f.label}`}
              onKeyDown={(event) => {
                // Strelkalar bilan bahoni o'zgartirish (radio guruh odati).
                const step = event.key === 'ArrowRight' || event.key === 'ArrowUp' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowDown' ? -1 : 0;
                if (!step) return;
                event.preventDefault();
                const next = Math.min(5, Math.max(1, (scores[f.key] ?? 0) + step));
                setScores((s) => ({ ...s, [f.key]: next }));
                (event.currentTarget.children[next - 1] as HTMLElement | undefined)?.focus();
              }}>
              {[1, 2, 3, 4, 5].map((n) => (
                <button key={n} type="button" role="radio" aria-checked={scores[f.key] === n} aria-label={`${f.label}: ${n}`}
                  tabIndex={scores[f.key] === n || (!scores[f.key] && n === 1) ? 0 : -1}
                  onClick={() => setScores((s) => ({ ...s, [f.key]: n }))}
                  className={`h-8 w-8 rounded-lg text-sm font-semibold ${scores[f.key] === n ? (n <= 2 ? 'bg-red-600 text-white' : 'bg-gray-900 text-white') : 'bg-white text-gray-600 ring-1 ring-gray-200'}`}>{n}</button>
              ))}
            </span>
          </div>
        ))}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <input className={`${inputClass} min-w-0 flex-1`} maxLength={500} placeholder="Izoh (ixtiyoriy)" value={note} onChange={(e) => setNote(e.target.value)} />
        <button type="button" className={primaryButton} disabled={!ready || busy} onClick={() => void save()}>{busy ? 'Saqlanmoqda…' : row.submittedAt ? 'Yangilaş' : 'Saqlaş'}</button>
      </div>
      <ErrorNote message={error} />
    </li>
  );
}
