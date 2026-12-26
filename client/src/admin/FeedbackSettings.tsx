import { useCallback, useEffect, useState } from 'react';
import { MessageSquareText } from 'lucide-react';
import { ErrorNote } from './studentUi';
import { inputClass, primaryButton, secondaryButton } from './ui';
import {
  addFeedbackQuestion, getQualitySettings, saveQualitySettings, updateFeedbackQuestion,
  type FeedbackTarget, type QualitySettings,
} from '../services/qualityApi';

const TARGET_LABEL: Record<FeedbackTarget, string> = {
  lesson: "O'qituvçi (har darsdan keyin)", support: "Support (mashğulotdan keyin)",
  manager: 'Guruh menejeri (oyiga bir marta)', accountant: 'Guruh moliyaçisi (oyiga bir marta)',
};
const EMPTY: Record<FeedbackTarget, string> = { lesson: '', support: '', manager: '', accountant: '' };

/**
 * Yoshulli Sozlamalari: o'quvchi xodimlarni baholaydigan savollar, har so'rovnoma uchun coin
 * va support slotiga sig'adigan o'quvchilar soni (support ish vaqti HR smenasidan olinadi).
 */
export default function FeedbackSettings() {
  const [data, setData] = useState<QualitySettings | null>(null);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [draft, setDraft] = useState(EMPTY);
  const load = useCallback(() => { getQualitySettings().then(setData).catch((e: Error) => setError(e.message)); }, []);
  useEffect(load, [load]);
  const run = async (fn: () => Promise<unknown>, ok = 'Saqlandi') => {
    setError(''); setMsg('');
    try { await fn(); setMsg(ok); load(); } catch (e) { setError((e as Error).message); }
  };

  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-6">
      <h3 className="mb-1 flex items-center gap-2 text-base font-bold text-gray-900"><MessageSquareText size={18} />Öquvçi baholaşi</h3>
      <p className="mb-4 text-sm text-gray-600">
        Öquvçi kabinetida xodimlar haqida qisqa savollarga «Ha» yoki «Yöq» deb javob beradi. Javob beriş majburiy emas.
        Natijalar har xodimning kartasida («Baholar») körinadi.
      </p>
      <ErrorNote message={error} />
      {msg && <p className="mb-3 text-sm text-green-700">{msg}</p>}
      {data && <>
        <div className="mb-5 grid gap-3 sm:grid-cols-2">
          <label className="block text-sm font-medium text-gray-700">Har sörovnoma uçun coin
            <input type="number" min={0} max={100} className={`${inputClass} mt-1`} value={data.coinPerSurvey}
              onChange={(e) => setData({ ...data, coinPerSurvey: Number(e.target.value) })} />
          </label>
          <label className="block text-sm font-medium text-gray-700">Bir soatlik support vaqtiga öquvçi
            <input type="number" min={1} max={30} className={`${inputClass} mt-1`} value={data.slotCapacity}
              onChange={(e) => setData({ ...data, slotCapacity: Number(e.target.value) })} />
          </label>
          <p className="text-xs text-gray-500 sm:col-span-2">Supportning iş kunlari va soatlari HR böliminda uning smenasidan olinadi.</p>
          <div className="sm:col-span-2">
            <button type="button" className={primaryButton}
              onClick={() => void run(() => saveQualitySettings({ coinPerSurvey: data.coinPerSurvey, slotCapacity: data.slotCapacity }))}>Saqlaş</button>
          </div>
        </div>
        <div className="space-y-4">
          {(Object.keys(TARGET_LABEL) as FeedbackTarget[]).map((target) => (
            <div key={target} className="rounded-xl border border-gray-200 p-4">
              <h4 className="mb-2 text-sm font-bold text-gray-900">{TARGET_LABEL[target]}</h4>
              <ul className="space-y-1">
                {data.questions.filter((q) => q.target === target).map((q) => (
                  <li key={q.id} className="flex items-center justify-between gap-2 text-sm">
                    <span className={q.isActive ? 'text-gray-900' : 'text-gray-400 line-through'}>{q.text}</span>
                    <button type="button" className={secondaryButton} onClick={() => void run(() => updateFeedbackQuestion(q.id, { isActive: !q.isActive }))}>{q.isActive ? 'Öçiriş' : 'Yoqiş'}</button>
                  </li>
                ))}
              </ul>
              <div className="mt-2 flex gap-2">
                <input className={`${inputClass} flex-1`} maxLength={300} placeholder="Yangi savol, masalan: Dars keç boşlandimi?" aria-label={`${TARGET_LABEL[target]}: yangi savol`}
                  value={draft[target]} onChange={(e) => setDraft({ ...draft, [target]: e.target.value })} />
                <button type="button" className={primaryButton} disabled={draft[target].trim().length < 3}
                  onClick={() => void run(async () => { await addFeedbackQuestion(target, draft[target]); setDraft({ ...draft, [target]: '' }); }, 'Savol qöşildi')}>Qöşiş</button>
              </div>
            </div>
          ))}
        </div>
      </>}
    </section>
  );
}
