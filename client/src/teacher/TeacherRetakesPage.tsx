import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { RotateCcw } from 'lucide-react';
import { ErrorNote } from '../admin/studentUi';
import { Badge, Dialog, EmptyState, inputClass, PageHeader, primaryButton, secondaryButton } from '../admin/ui';
import { getMyRetakes, retakeDone, type Makeup } from '../makeups/makeupsApi';
import { GroupRetakes } from '../admin/TeacherRatingPage';
import { getGroupRetakes, type GroupRetake } from '../services/teacherRatingApi';

const day = (value: string) => { const [year, month, date] = value.slice(0, 10).split('-'); return `${date}.${month}.${year}`; };

/**
 * O'qituvchi: mavzu testida 1–2-darajada past natija olgan o'quvchilar. Mavzu yaxshi o'zlashtirilmagan, shuning uchun
 * o'qituvchi uni o'zi qayta o'tadi: supportga o'tkazib bo'lmaydi (rahbar qarori, o'qituvchi darsni sifatli o'tishi uchun).
 */
export default function TeacherRetakesPage() {
  const [items, setItems] = useState<Makeup[] | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<number | null>(null);
  const [doneFor, setDoneFor] = useState<Makeup | null>(null);

  const load = useCallback(() => {
    getMyRetakes().then(setItems).catch((cause: Error) => { setError(cause.message); setItems([]); });
  }, []);
  useEffect(() => { load(); }, [load]);
  const [groupItems, setGroupItems] = useState<GroupRetake[] | null>(null);
  useEffect(() => { getGroupRetakes().then((r) => setGroupItems(r.items)).catch(() => setGroupItems([])); }, []);

  async function run(id: number, action: () => Promise<unknown>) {
    setBusy(id);
    setError('');
    try { await action(); load(); } catch (cause) { setError(cause instanceof Error ? cause.message : 'Amal bajarilmadi.'); } finally { setBusy(null); }
  }

  const open = (items ?? []).filter((item) => item.status === 'open');
  const closed = (items ?? []).filter((item) => item.status !== 'open');

  return (
    <div className="space-y-5">
      <PageHeader
        icon={<RotateCcw size={22} />}
        title="Qayta ötiş"
        description="Öquvçi mavzu testining 1 yoki 2-darajasida past natija olsa, mavzu yaxşi özlaştirilmagan hisoblanadi va uni özingiz qayta ötib berasiz. Ötgaç, öquvçiga test yana oçiladi."
      />
      {error && <ErrorNote message={error} />}
      <GroupRetakes items={groupItems} />
      {items === null ? <p className="text-sm text-gray-500">Yuklanmoqda…</p> : open.length === 0 ? (
        <EmptyState icon={<RotateCcw size={22} />} title="Qayta ötiladigan mavzu yöq" text="Öquvçi mavzu testidan past natija olsa, u şu yerda mavzu bilan paydo böladi." />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="bg-gray-50 text-xs text-gray-500">
              <tr><th className="px-4 py-3">Öquvçi</th><th className="px-4 py-3">Guruh</th><th className="px-4 py-3">Mavzu</th><th className="px-4 py-3">Sababi</th><th className="px-4 py-3" /></tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {open.map((item) => (
                <tr key={item.id}>
                  <td className="px-4 py-3 font-semibold text-gray-900">{item.studentName}</td>
                  <td className="px-4 py-3 text-gray-600">{item.groupName}<div className="text-xs text-gray-400">dars: {day(item.lessonDate)}</div></td>
                  <td className="px-4 py-3 text-gray-800">{item.topic || item.lessonTopic}</td>
                  <td className="px-4 py-3 text-xs text-gray-500">{item.note}</td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex flex-wrap justify-end gap-2">
                      <button type="button" disabled={busy === item.id} className={primaryButton} onClick={() => setDoneFor(item)}>Qayta ötdim</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {doneFor && <RetakeDoneDialog item={doneFor} onClose={() => setDoneFor(null)}
        onSave={(online, link, note) => { const id = doneFor.id; setDoneFor(null); void run(id, () => retakeDone(id, note, online, link)); }} />}
      {closed.length > 0 && (
        <div className="rounded-xl border border-gray-200 bg-white p-4">
          <h3 className="mb-2 text-sm font-semibold text-gray-700">Yopilganlar</h3>
          <ul className="divide-y divide-gray-100 text-sm">
            {closed.slice(0, 30).map((item) => (
              <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span><b className="text-gray-900">{item.studentName}</b> · {item.topic || item.lessonTopic}</span>
                <Badge className={item.status === 'done' ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600'}>
                  {item.status === 'done' ? `Ötildi${item.online ? ' (onlayn)' : ''}${item.completedAt ? ` · ${day(item.completedAt)}` : ''}` : 'Bekor qilingan'}
                </Badge>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/** Qayta o'tildi: sinfda yoki onlayn (Telegram/Zoom). Belgilangach o'quvchiga test yana ochiladi. */
function RetakeDoneDialog({ item, onClose, onSave }: { item: Makeup; onClose: () => void; onSave: (online: boolean, link: string, note: string) => void }) {
  const [online, setOnline] = useState(false);
  const [link, setLink] = useState('');
  const [note, setNote] = useState('');
  const [attended, setAttended] = useState(false);
  const [error, setError] = useState('');
  return (
    <Dialog title="Mavzu qayta ötildi" description="Belgilangaç öquvçiga şu mavzu testi yana oçiladi." onClose={onClose}
      onSubmit={(event: FormEvent) => {
        event.preventDefault();
        if (!attended) return setError('Öquvçi darsda qatnaşganini belgilang.');
        if (online && link.trim() && !link.trim().startsWith('https://')) return setError('Havola https:// bilan boşlansin.');
        onSave(online, link, note);
      }}>
      <p className="text-sm text-gray-600"><b>{item.studentName}</b> · {item.groupName} · {item.topic || item.lessonTopic}</p>
      <div className="flex gap-2">
        {([[false, 'Sinfda'], [true, 'Onlayn (Telegram, Zoom)']] as const).map(([value, label]) => (
          <button key={label} type="button" onClick={() => setOnline(value)}
            className={`flex-1 rounded-lg border px-3 py-2 text-sm font-semibold ${online === value ? 'border-gray-900 bg-gray-900 text-white' : 'border-gray-200 bg-white text-gray-700 hover:border-gray-400'}`}>{label}</button>
        ))}
      </div>
      {online && <label className="block"><span className="mb-1 block text-sm font-semibold text-gray-700">Dars havolasi (ixtiyoriy)</span>
        <input value={link} maxLength={300} placeholder="https://" onChange={(e) => setLink(e.target.value)} className={inputClass} /></label>}
      <label className="block"><span className="mb-1 block text-sm font-semibold text-gray-700">Izoh (ixtiyoriy)</span>
        <input value={note} maxLength={1000} onChange={(e) => setNote(e.target.value)} className={inputClass} /></label>
      <label className="flex items-center gap-2 text-sm text-gray-700">
        <input type="checkbox" checked={attended} onChange={(e) => setAttended(e.target.checked)} className="h-4 w-4 accent-green-700" />Öquvçi darsda qatnaşdi (yöqlama)
      </label>
      {error && <ErrorNote message={error} />}
      <div className="flex justify-end gap-2"><button type="button" className={secondaryButton} onClick={onClose}>Bekor</button><button type="submit" className={primaryButton}>Ötildi</button></div>
    </Dialog>
  );
}
