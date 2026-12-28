import { useEffect, useState } from 'react';
import { getStaffRatings, type FeedbackTarget, type StaffRatings } from '../services/qualityApi';
import { ErrorNote } from './studentUi';

const TARGET_LABEL: Record<FeedbackTarget, string> = {
  lesson: 'Darslar haqida', support: 'Support mashğulotlari haqida', manager: 'Menejer sifatida', accountant: 'Moliyaçi sifatida',
};
const COMMENT_LABEL: Record<FeedbackTarget, string> = { lesson: "O'qituvçi sifatida", support: 'Support sifatida', manager: 'Menejer sifatida', accountant: 'Moliyaçi sifatida' };
const PERIODS = [30, 90, 365] as const;

/**
 * Xodim kartasi: o'quvchilar shu xodim haqida bergan javoblari. Savollar muammo shaklida yozilgan
 * ("Dars keç boşlandimi?"), shuning uchun "Ha" ulushi qancha katta bo'lsa, shuncha yomon.
 */
export default function StaffRatingsCard({ userId }: { userId: number | null }) {
  const [days, setDays] = useState<(typeof PERIODS)[number]>(90);
  const [data, setData] = useState<StaffRatings | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!userId) return;
    let alive = true;
    getStaffRatings(userId, days).then((d) => { if (alive) { setData(d); setError(''); } }).catch((e: Error) => { if (alive) setError(e.message); });
    return () => { alive = false; };
  }, [userId, days]);

  if (!userId) return <p className="rounded-2xl border border-gray-200 bg-white p-5 text-sm text-gray-500">Xodimning tizim hisobi yöq, şuning uçun öquvçilar uni baholay olmaydi.</p>;
  const targets = [...new Set(data?.questions.map((q) => q.target) ?? [])];
  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-bold text-gray-900">Öquvçilar bahosi</h3>
          <p className="text-sm text-gray-600">Savollar muammo şaklida: «Ha» qança köp bölsa, şunça yomon.{data ? ` Javoblar: ${data.responses} ta.` : ''}</p>
        </div>
        <div className="flex gap-1" role="group" aria-label="Davr">
          {PERIODS.map((d) => (
            <button key={d} type="button" aria-pressed={days === d} onClick={() => setDays(d)}
              className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${days === d ? 'bg-gray-900 text-white' : 'bg-gray-100 text-gray-700'}`}>{d === 365 ? '1 yil' : `${d} kun`}</button>
          ))}
        </div>
      </div>
      <ErrorNote message={error} />
      {data && data.questions.length === 0 && data.comments.length === 0 && <p className="text-sm text-gray-500">Bu davrda öquvçilar bu xodim haqida javob bermagan.</p>}
      {targets.map((target) => (
        <div key={target} className="mt-3">
          <h4 className="mb-1 text-sm font-semibold text-gray-800">{TARGET_LABEL[target]}</h4>
          <table className="w-full text-sm">
            <thead><tr className="text-left text-xs text-gray-500"><th className="py-1 font-medium">Savol</th><th className="w-20 py-1 font-medium">Ha</th><th className="w-20 py-1 font-medium">Yöq</th><th className="w-28 py-1 font-medium">«Ha» ulushi</th></tr></thead>
            <tbody>
              {data!.questions.filter((q) => q.target === target).map((q) => {
                const total = q.yes + q.no;
                const pct = total ? Math.round((q.yes / total) * 100) : 0;
                return (
                  <tr key={q.questionId} className="border-t border-gray-100">
                    <td className="py-1.5 text-gray-900">{q.text}</td>
                    <td className="py-1.5">{q.yes}</td>
                    <td className="py-1.5">{q.no}</td>
                    <td className={`py-1.5 font-semibold ${pct >= 30 ? 'text-red-700' : pct >= 15 ? 'text-amber-700' : 'text-green-700'}`}>{pct} %</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ))}
      {data && data.comments.length > 0 && (
        <div className="mt-5">
          <h4 className="text-sm font-semibold text-gray-800">Öquvçilar yozgan şikoyat va fikrlar <span className="font-normal text-gray-500">({data.comments.length})</span></h4>
          <p className="mb-2 text-xs text-gray-500">Öquvçi ismi körsatilmaydi: u xodimdan qörqmasdan yozişi uçun.</p>
          <ul className="space-y-2">
            {data.comments.map((c, i) => (
              <li key={i} className="rounded-xl border border-gray-200 px-4 py-3">
                <p className="whitespace-pre-line text-sm text-gray-900">{c.text}</p>
                <p className="mt-1 text-xs text-gray-500">{COMMENT_LABEL[c.target]} · {new Date(c.createdAt).toLocaleDateString('ru-RU', { timeZone: 'Asia/Tashkent' })}</p>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
