import { useCallback, useEffect, useState } from 'react';
import { Star } from 'lucide-react';
import { getAdminUser } from '../services/auth';
import { ErrorNote } from '../admin/studentUi';
import { Badge, PageHeader, inputClass, primaryButton, secondaryButton } from '../admin/ui';
import {
  addFeedbackQuestion, getQualityReport, getQualitySettings, getSupportSchedules, saveQualitySettings, saveSupportSchedule,
  updateFeedbackQuestion, type FeedbackQuestion, type QualityReport, type QualitySettings, type SupportSchedule,
} from '../services/qualityApi';

type Tab = 'ratings' | 'weekly' | 'support' | 'settings';
const TARGET_LABEL: Record<FeedbackQuestion['target'], string> = { lesson: "O'qituvçi (dars)", support: 'Support', manager: 'Menejer' };
const WEEKDAYS = ['Du', 'Se', 'Ço', 'Pa', 'Ju', 'Şa', 'Ya'];
const day = (iso: string) => { const [y, m, d] = iso.slice(0, 10).split('-'); return `${d}.${m}.${y}`; };

/** Rahbariyat: o'quvchi baholari, haftalik so'rovnoma bajarilishi, support jadvali va sozlamalar. */
export default function QualityPage() {
  const isOwner = getAdminUser()?.role === 'superadmin';
  const [tab, setTab] = useState<Tab>('ratings');
  const tabs: Array<{ id: Tab; label: string }> = [
    { id: 'ratings', label: 'Öquvçi baholari' }, { id: 'weekly', label: 'Haftalik sörovnoma' },
    { id: 'support', label: 'Support jadvali' }, { id: 'settings', label: 'Savollar va sozlamalar' },
  ];
  return (
    <div className="space-y-4">
      <PageHeader icon={<Star size={20} />} title="Sifat va support"
        description="Öquvçi har dars, support mashğuloti va oyiga bir marta menejer haqida «Yöq / Ha / Ha, 2+ marta» deb javob beradi. «Ha, 2+» köp bölsa xodim qizil bilan belgilanadi." />
      <div className="inline-flex flex-wrap gap-1 rounded-2xl border border-gray-200 bg-white p-1" role="tablist">
        {tabs.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}
            className={`rounded-xl px-4 py-2 text-sm font-semibold ${tab === t.id ? 'bg-gray-900 text-white' : 'text-gray-600 hover:bg-gray-100'}`}>{t.label}</button>
        ))}
      </div>
      {(tab === 'ratings' || tab === 'weekly') && <ReportTab tab={tab} />}
      {tab === 'support' && <SupportTab />}
      {tab === 'settings' && <SettingsTab canEdit={isOwner} />}
    </div>
  );
}

function ReportTab({ tab }: { tab: 'ratings' | 'weekly' }) {
  const [days, setDays] = useState(30);
  const [report, setReport] = useState<QualityReport | null>(null);
  const [error, setError] = useState('');
  useEffect(() => { getQualityReport(days).then(setReport).catch((e: Error) => setError(e.message)); }, [days]);

  if (tab === 'weekly') {
    return <section className="rounded-2xl border border-gray-200 bg-white p-4">
      <ErrorNote message={error} />
      <p className="mb-3 text-sm text-gray-600">Oxirgi 4 hafta. Joriy hafta yakşanbagaça töldiriladi; tugagan haftada töldirilmagan har öquvçi uçun jarima (Jarimalar sahifasida).</p>
      {report && report.weekly.length === 0 && <p className="text-sm text-gray-500">Hali sörovnoma yöq.</p>}
      <table className="w-full text-sm">
        <thead><tr className="text-left text-gray-500"><th className="py-2">Hafta</th><th>Xodim</th><th>Töldirildi</th></tr></thead>
        <tbody>
          {report?.weekly.map((w) => {
            const past = w.weekStart < report.currentWeek;
            const missed = w.total - w.submitted;
            return <tr key={`${w.weekStart}:${w.userId}:${w.role}`} className="border-t border-gray-100">
              <td className="py-2">{day(w.weekStart)}{!past && <span className="ml-1 text-xs text-gray-500">(joriy)</span>}</td>
              <td>{w.name} <span className="text-gray-500">· {w.role === 'support' ? 'support' : "o'qituvçi"}</span></td>
              <td><b className={past && missed > 0 ? 'text-red-600' : 'text-gray-900'}>{w.submitted} / {w.total}</b>{past && missed > 0 && <span className="ml-1 text-xs text-red-600">{missed} ta töldirilmadi</span>}</td>
            </tr>;
          })}
        </tbody>
      </table>
    </section>;
  }
  return <section className="rounded-2xl border border-gray-200 bg-white p-4">
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
      <p className="text-sm text-gray-600">Qizil: kamida 5 ta javob va "Ha, 2+" ulushi {report?.thresholdPct ?? 20} % dan köp. Bu xodimni tahlil qiliş kerak.</p>
      <select className={`${inputClass} w-36`} value={days} onChange={(e) => setDays(Number(e.target.value))} aria-label="Davr">
        <option value={7}>Oxirgi 7 kun</option><option value={30}>Oxirgi 30 kun</option><option value={90}>Oxirgi 90 kun</option>
      </select>
    </div>
    <ErrorNote message={error} />
    {report && report.people.length === 0 && <p className="text-sm text-gray-500">Bu davrda baho yöq.</p>}
    <table className="w-full text-sm">
      <thead><tr className="text-left text-gray-500"><th className="py-2">Xodim</th><th>Nima uçun</th><th>Sörovnoma</th><th>Yöq / Ha / Ha 2+</th><th>Ha 2+</th></tr></thead>
      <tbody>
        {report?.people.map((p) => (
          <tr key={`${p.userId}:${p.target}`} className={`border-t border-gray-100 ${p.flagged ? 'bg-red-50' : ''}`}>
            <td className="py-2 font-medium text-gray-900">{p.name}</td>
            <td>{TARGET_LABEL[p.target]}</td>
            <td>{p.responses}</td>
            <td className="text-gray-600">{p.no} / {p.yes} / {p.yes2}</td>
            <td>{p.flagged ? <Badge className="bg-red-100 text-red-800">{p.yes2Pct} % · tahlil kerak</Badge> : <span>{p.yes2Pct} %</span>}</td>
          </tr>
        ))}
      </tbody>
    </table>
  </section>;
}

function SupportTab() {
  const [list, setList] = useState<SupportSchedule[] | null>(null);
  const [error, setError] = useState('');
  const load = useCallback(() => { getSupportSchedules().then(setList).catch((e: Error) => setError(e.message)); }, []);
  useEffect(load, [load]);
  return <section className="space-y-2">
    <ErrorNote message={error} />
    <p className="text-sm text-gray-600">Support işlaydigan kunlar va soatlar. Öquvçilar kabinetdan 1 soatlik bös vaqtga özi yoziladi.</p>
    {list && list.length === 0 && <p className="text-sm text-gray-500">Filialda support o'qituvçi yöq.</p>}
    {list?.map((s) => <ScheduleRow key={s.userId} s={s} onSaved={load} />)}
  </section>;
}

function ScheduleRow({ s, onSaved }: { s: SupportSchedule; onSaved: () => void }) {
  const [weekdays, setWeekdays] = useState<number[]>(s.weekdays);
  const [start, setStart] = useState(s.startHour);
  const [end, setEnd] = useState(s.endHour);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const toggle = (d: number) => setWeekdays((w) => (w.includes(d) ? w.filter((x) => x !== d) : [...w, d].sort()));
  const save = async () => {
    setError(''); setMsg('');
    try { await saveSupportSchedule(s.userId, { weekdays, startHour: start, endHour: end }); setMsg('Saqlandi'); onSaved(); }
    catch (e) { setError((e as Error).message); }
  };
  const hours = Array.from({ length: 25 }, (_, h) => h);
  return <div className="rounded-2xl border border-gray-200 bg-white p-3">
    <div className="flex flex-wrap items-center gap-3">
      <b className="min-w-40 text-gray-900">{s.name}</b>
      <span className="flex gap-1">
        {WEEKDAYS.map((label, i) => (
          <button key={label} type="button" aria-pressed={weekdays.includes(i + 1)} onClick={() => toggle(i + 1)}
            className={`h-9 w-10 rounded-lg text-sm font-semibold ${weekdays.includes(i + 1) ? 'bg-gray-900 text-white' : 'bg-gray-100 text-gray-600'}`}>{label}</button>
        ))}
      </span>
      <label className="flex items-center gap-1 text-sm text-gray-700">soat
        <select className={`${inputClass} w-20`} value={start} onChange={(e) => setStart(Number(e.target.value))}>{hours.slice(0, 24).map((h) => <option key={h} value={h}>{String(h).padStart(2, '0')}:00</option>)}</select>
        –
        <select className={`${inputClass} w-20`} value={end} onChange={(e) => setEnd(Number(e.target.value))}>{hours.slice(1).map((h) => <option key={h} value={h}>{String(h).padStart(2, '0')}:00</option>)}</select>
      </label>
      <button type="button" className={primaryButton} onClick={() => void save()}>Saqlaş</button>
      {msg && <span className="text-sm text-green-700">{msg}</span>}
    </div>
    <ErrorNote message={error} />
  </div>;
}

function SettingsTab({ canEdit }: { canEdit: boolean }) {
  const [data, setData] = useState<QualitySettings | null>(null);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [draft, setDraft] = useState<Record<FeedbackQuestion['target'], string>>({ lesson: '', support: '', manager: '' });
  const load = useCallback(() => { getQualitySettings().then(setData).catch((e: Error) => setError(e.message)); }, []);
  useEffect(load, [load]);
  const run = async (fn: () => Promise<unknown>, ok = 'Saqlandi') => {
    setError(''); setMsg('');
    try { await fn(); setMsg(ok); load(); } catch (e) { setError((e as Error).message); }
  };
  if (!data) return <ErrorNote message={error} />;
  return <section className="space-y-4">
    <ErrorNote message={error} />
    {msg && <p className="text-sm text-green-700">{msg}</p>}
    {!canEdit && <p className="text-sm text-gray-500">Savollar va sozlamalarni faqat superadmin özgartiradi.</p>}
    <div className="grid gap-3 rounded-2xl border border-gray-200 bg-white p-4 sm:grid-cols-3">
      {([['coinPerSurvey', 'Har sörovnoma uçun coin'], ['yes2ThresholdPct', '"Ha, 2+" chegarasi, %'], ['slotCapacity', 'Bir soatlik slotga öquvçi']] as const).map(([key, label]) => (
        <label key={key} className="block text-sm font-medium text-gray-700">{label}
          <input type="number" min={key === "slotCapacity" ? 1 : 0} className={`${inputClass} mt-1`} disabled={!canEdit} value={data[key]}
            onChange={(e) => setData({ ...data, [key]: Number(e.target.value) })} />
        </label>
      ))}
      {canEdit && <div className="sm:col-span-3"><button type="button" className={primaryButton}
        onClick={() => void run(() => saveQualitySettings({ coinPerSurvey: data.coinPerSurvey, yes2ThresholdPct: data.yes2ThresholdPct, slotCapacity: data.slotCapacity }))}>Sozlamalarni saqlaş</button></div>}
    </div>
    {(Object.keys(TARGET_LABEL) as FeedbackQuestion['target'][]).map((target) => (
      <div key={target} className="rounded-2xl border border-gray-200 bg-white p-4">
        <h3 className="mb-2 text-sm font-bold text-gray-900">{TARGET_LABEL[target]} haqida savollar</h3>
        <p className="mb-2 text-xs text-gray-500">Savolni muammo sifatida yozing ("Dars keç boşlandimi?"), shunda "Ha, 2+" yomon belgi böladi.</p>
        <ul className="space-y-1">
          {data.questions.filter((q) => q.target === target).map((q) => (
            <li key={q.id} className="flex items-center justify-between gap-2 text-sm">
              <span className={q.isActive ? 'text-gray-900' : 'text-gray-400 line-through'}>{q.text}</span>
              {canEdit && <button type="button" className={secondaryButton} onClick={() => void run(() => updateFeedbackQuestion(q.id, { isActive: !q.isActive }))}>{q.isActive ? 'Öçiriş' : 'Yoqiş'}</button>}
            </li>
          ))}
        </ul>
        {canEdit && <div className="mt-2 flex gap-2">
          <input className={`${inputClass} flex-1`} maxLength={300} placeholder="Yangi savol" value={draft[target]} onChange={(e) => setDraft({ ...draft, [target]: e.target.value })} />
          <button type="button" className={primaryButton} disabled={draft[target].trim().length < 3}
            onClick={() => void run(async () => { await addFeedbackQuestion(target, draft[target]); setDraft({ ...draft, [target]: '' }); }, 'Savol qöşildi')}>Qöşiş</button>
        </div>}
      </div>
    ))}
  </section>;
}
