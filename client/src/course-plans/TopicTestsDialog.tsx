import { useCallback, useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { adminApi } from '../services/adminApi';
import { Dialog, inputClass, primaryButton, secondaryButton } from '../admin/ui';
import { ErrorNote } from '../admin/studentUi';
import QuestionFileTools from '../components/QuestionFileTools';

/** `needsReview` faqat ekranda: AI javobni taxmin qilgan savol. Serverga yuborilmaydi. */
type Question = { text: string; options: string[]; correct: number; needsReview?: boolean };
type Level = { id: number | null; level: number; passPercent: number; questions: Question[]; isPublished: boolean; attempts: number };
type Result = { id: number; level: number; studentName: string; groupName: string | null; correct: number; total: number; percent: number; passed: boolean; fault: 'teacher' | 'student' | null; createdAt: string };

const FAULT = { teacher: "O'qituvçi aybdor · supportga", student: "Öquvçi aybdor · ogohlantiriş" } as const;
const MAX_QUESTIONS = 50;
const emptyQuestion = (): Question => ({ text: '', options: ['', '', '', ''], correct: 0 });

/** Bo'sh qoldirilgan variantlarni olib tashlaydi va to'g'ri javob raqamini shunga moslaydi. */
function compactQuestion(q: Question): Question {
  const kept = q.options.map((text, index) => ({ text, index })).filter((o) => o.text.trim());
  const correct = kept.findIndex((o) => o.index === q.correct);
  return { text: q.text, options: kept.map((o) => o.text), correct: correct < 0 ? -1 : correct };
}

/**
 * Examiner: mavzu bo'yicha 3 darajali uy vazifasi testi. Har daraja uchun savollar, to'g'ri javob va o'tish foizi.
 * 1–2-darajada past natija — o'qituvchi aybdor (o'quvchi supportga), 3-darajada — o'quvchi aybdor (ogohlantirish).
 */
export default function TopicTestsDialog({ unitId, title, onClose, initialLevel = 1 }: { unitId: number; title: string; onClose: () => void; initialLevel?: number }) {
  const [levels, setLevels] = useState<Level[] | null>(null);
  const [subject, setSubject] = useState('');
  const [importNote, setImportNote] = useState('');
  const [active, setActive] = useState(initialLevel);
  const [results, setResults] = useState<Result[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState('');

  const load = useCallback(() => {
    adminApi<{ levels: Level[]; unit: { subject: string } }>(`/topic-tests/units/${unitId}`).then((d) => { setLevels(d.levels); setSubject(d.unit?.subject ?? ''); }).catch((e: Error) => setError(e.message));
    adminApi<Result[]>(`/topic-tests/units/${unitId}/results`).then(setResults).catch(() => setResults([]));
  }, [unitId]);
  useEffect(load, [load]);

  const cur = levels?.find((l) => l.level === active);
  const patch = (fn: (l: Level) => Level) => { setSaved(''); setLevels((ls) => ls?.map((l) => (l.level === active ? fn(l) : l)) ?? null); };
  const patchQ = (i: number, fn: (q: Question) => Question) => patch((l) => ({ ...l, questions: l.questions.map((q, k) => (k === i ? fn(q) : q)) }));

  const save = async () => {
    if (!cur) return;
    setBusy(true); setError(''); setSaved('');
    try {
      await adminApi(`/topic-tests/units/${unitId}/levels/${active}`, {
        method: 'PUT', body: JSON.stringify({ passPercent: cur.passPercent, isPublished: cur.isPublished, questions: cur.questions.map(compactQuestion) }),
      });
      setSaved('Saqlandi'); load();
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };

  return (
    <Dialog title={`Testlar: ${title}`} description="Öquvçi uyda işlaydi. 1–2-darajada past natija: o'qituvçi aybdor, öquvçi mavzuni qayta ötiş uçun supportga. 3-darajada: öquvçiga ogohlantiriş." onClose={onClose} large>
      <div className="mb-3 inline-flex gap-1 rounded-2xl border border-gray-200 bg-white p-1" role="tablist">
        {[1, 2, 3].map((n) => {
          const l = levels?.find((x) => x.level === n);
          return <button key={n} type="button" role="tab" aria-selected={active === n} onClick={() => { setActive(n); setImportNote(''); }}
            className={`rounded-xl px-4 py-2 text-sm font-semibold ${active === n ? 'bg-gray-900 text-white' : 'text-gray-600 hover:bg-gray-100'}`}>
            {n}-daraja{l?.isPublished ? ' ✓' : ''}
          </button>;
        })}
      </div>
      {!cur ? <p className="text-sm text-gray-500">Yuklanmoqda…</p> : <>
        <div className="flex flex-wrap items-end gap-3">
          <label className="block text-sm font-medium text-gray-700">Ötiş foizi
            <input type="number" min={1} max={100} className={`${inputClass} mt-1 w-28`} value={cur.passPercent}
              onChange={(e) => patch((l) => ({ ...l, passPercent: Number(e.target.value) }))} />
          </label>
          <label className="mb-2 flex items-center gap-2 text-sm font-medium text-gray-700">
            <input type="checkbox" checked={cur.isPublished} onChange={(e) => patch((l) => ({ ...l, isPublished: e.target.checked }))} />
            Naşr qilingan (öquvçilarga körinadi)
          </label>
          {cur.attempts > 0 && <span className="mb-2 text-xs text-gray-500">{cur.attempts} ta öquvçi işlagan</span>}
        </div>

        <div className="mt-3">
          <QuestionFileTools subject={subject} title={`${title}: ${active}-daraja`} questions={cur.questions} showTemplate={active === 1} limit={MAX_QUESTIONS}
            onImport={(added, note) => { setImportNote(note); patch((l) => ({ ...l, questions: [...l.questions.filter((q) => q.text.trim()), ...added.map((q) => ({ text: q.text, options: q.options, correct: q.correct, needsReview: q.needsReview }))] })); }} />
          {importNote && <p className="mt-1 text-sm text-emerald-700">{importNote} Saqlaşni unutmang.</p>}
        </div>

        <ol className="mt-3 space-y-3">
          {cur.questions.map((q, i) => (
            <li key={i} className="rounded-xl border border-gray-200 p-3">
              <div className="flex items-start gap-2">
                <span className="mt-2 text-sm font-semibold text-gray-500">{i + 1}.</span>
                {q.needsReview && <span className="mt-2 shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800" title="AI tögri javobni taxmin qildi">Tekşiring</span>}
                <textarea className={`${inputClass} min-h-[44px] flex-1 py-2`} rows={2} maxLength={1000} placeholder="Savol matni" value={q.text}
                  onChange={(e) => patchQ(i, (x) => ({ ...x, text: e.target.value }))} />
                <button type="button" className="rounded-lg p-2 text-gray-400 hover:bg-red-50 hover:text-red-600" aria-label="Savolni öçiriş"
                  onClick={() => patch((l) => ({ ...l, questions: l.questions.filter((_, k) => k !== i) }))}><Trash2 size={15} /></button>
              </div>
              <div className="mt-2 grid gap-2 pl-6 sm:grid-cols-2">
                {q.options.map((o, j) => (
                  <label key={j} className={`flex items-center gap-2 rounded-lg border px-2 py-1.5 ${q.correct === j ? 'border-emerald-400 bg-emerald-50' : 'border-gray-200'}`}>
                    <input type="radio" name={`c-${active}-${i}`} checked={q.correct === j} onChange={() => patchQ(i, (x) => ({ ...x, correct: j, needsReview: false }))} aria-label="Tögri javob" />
                    <input className="min-w-0 flex-1 bg-transparent text-sm outline-none" maxLength={300} placeholder={`${j + 1}-variant`} value={o}
                      onChange={(e) => patchQ(i, (x) => ({ ...x, options: x.options.map((v, k) => (k === j ? e.target.value : v)) }))} />
                    {q.options.length > 2 && <button type="button" className="text-gray-400 hover:text-red-600" aria-label="Variantni öçiriş"
                      onClick={() => patchQ(i, (x) => ({ ...x, options: x.options.filter((_, k) => k !== j), correct: x.correct === j ? 0 : x.correct > j ? x.correct - 1 : x.correct }))}><Trash2 size={13} /></button>}
                  </label>
                ))}
                {q.options.length < 6 && <button type="button" className="text-left text-sm font-semibold text-emerald-700" onClick={() => patchQ(i, (x) => ({ ...x, options: [...x.options, ''] }))}>+ variant</button>}
              </div>
            </li>
          ))}
        </ol>
        <button type="button" className={`${secondaryButton} mt-3`} disabled={cur.questions.length >= MAX_QUESTIONS} onClick={() => patch((l) => ({ ...l, questions: [...l.questions, emptyQuestion()] }))}><Plus size={15} />Savol qöşiş</button>

        <ErrorNote message={error} />
        <div className="mt-4 flex items-center justify-end gap-3">
          {saved && <span className="text-sm text-green-700">{saved}</span>}
          <button type="button" className={secondaryButton} onClick={onClose}>Yopiş</button>
          <button type="button" className={primaryButton} disabled={busy} onClick={() => void save()}>{busy ? 'Saqlanmoqda…' : `${active}-darajani saqlaş`}</button>
        </div>

        <h4 className="mt-6 text-sm font-bold text-gray-900">Natijalar</h4>
        {results.length === 0 ? <p className="mt-1 text-sm text-gray-500">Hali hech kim işlamagan.</p> : (
          <ul className="mt-2 divide-y divide-gray-100 rounded-xl border border-gray-100 text-sm">
            {results.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                <span><b>{r.studentName}</b> <span className="text-gray-500">· {r.groupName ?? '—'} · {r.level}-daraja</span></span>
                <span className="flex items-center gap-2">
                  <b className={r.passed ? 'text-green-700' : 'text-red-600'}>{r.correct} / {r.total} · {Math.round(r.percent)} %</b>
                  {r.fault && <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs text-amber-800">{FAULT[r.fault]}</span>}
                </span>
              </li>
            ))}
          </ul>
        )}
      </>}
    </Dialog>
  );
}
