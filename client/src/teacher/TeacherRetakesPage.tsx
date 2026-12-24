import { useCallback, useEffect, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { ErrorNote } from '../admin/studentUi';
import { Badge, EmptyState, PageHeader, primaryButton, secondaryButton } from '../admin/ui';
import { getMyRetakes, retakeDone, retakeToSupport, type Makeup } from '../makeups/makeupsApi';

const day = (value: string) => { const [year, month, date] = value.slice(0, 10).split('-'); return `${date}.${month}.${year}`; };

/**
 * O'qituvchi: mavzu testida 1–2-darajada past natija olgan o'quvchilar. Mavzu yaxshi o'zlashtirilmagan, shuning uchun
 * o'qituvchi uni qayta o'tadi. O'tolmasa, supportga o'tkazadi (shunda support o'tadi va pul unga yoziladi).
 */
export default function TeacherRetakesPage() {
  const [items, setItems] = useState<Makeup[] | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<number | null>(null);

  const load = useCallback(() => {
    getMyRetakes().then(setItems).catch((cause: Error) => { setError(cause.message); setItems([]); });
  }, []);
  useEffect(() => { load(); }, [load]);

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
        description="Öquvçi mavzu testining 1 yoki 2-darajasida past natija olsa, mavzu yaxşi özlaştirilmagan hisoblanadi va uni qayta ötib berasiz. Ötolmasangiz, supportga ötkazing."
      />
      {error && <ErrorNote message={error} />}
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
                      <button type="button" disabled={busy === item.id} className={primaryButton} onClick={() => void run(item.id, () => retakeDone(item.id))}>Qayta ötdim</button>
                      <button type="button" disabled={busy === item.id} className={secondaryButton}
                        onClick={() => { if (window.confirm(`${item.studentName}: bu mavzu supportga ötkazilsinmi?`)) void run(item.id, () => retakeToSupport(item.id)); }}>Supportga ötkaziş</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {closed.length > 0 && (
        <div className="rounded-xl border border-gray-200 bg-white p-4">
          <h3 className="mb-2 text-sm font-semibold text-gray-700">Yopilganlar</h3>
          <ul className="divide-y divide-gray-100 text-sm">
            {closed.slice(0, 30).map((item) => (
              <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span><b className="text-gray-900">{item.studentName}</b> · {item.topic || item.lessonTopic}</span>
                <Badge className={item.status === 'done' ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600'}>
                  {item.status === 'done' ? `Ötildi${item.completedAt ? ` · ${day(item.completedAt)}` : ''}` : 'Bekor qilingan'}
                </Badge>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
