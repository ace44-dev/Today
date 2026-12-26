import { useMemo, useState } from "react";
import { setProbationTestPlan, type ProbationTopic, type TestPlanItem } from "../services/hrApi";
import { ErrorNote } from "./studentUi";
import { inputClass, primaryButton } from "./ui";

/**
 * Sinov testi alohida kiritilmaydi: HR yo'riqnoma darslaridan (har dars bitta mavzu) nechta savol tushishini tanlaydi.
 * Xodim avvalgi urinişda xato qilgan mavzulardan ko‘proq tuşadi, jami soni o‘zgarmaydi.
 */
export default function ProbationTestPlan({ employeeId, topics, plan, canEdit, onSaved }: {
  employeeId: number; topics: ProbationTopic[]; plan: TestPlanItem[] | null | undefined; canEdit: boolean; onSaved: () => void;
}) {
  const initial = useMemo(() => Object.fromEntries((plan ?? []).map((p) => [p.lessonId, String(p.count)])), [plan]);
  const [counts, setCounts] = useState<Record<number, string>>(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  const groups = useMemo(() => {
    const map = new Map<string, ProbationTopic[]>();
    for (const t of topics) map.set(t.guideTitle, [...(map.get(t.guideTitle) ?? []), t]);
    return [...map.entries()];
  }, [topics]);
  // Faqat hozir mavjud mavzular sanaladi: nashrdan olingan yo'riqnoma darsi rejada qolgan bo'lsa ham jamiga kirmaydi.
  const total = topics.reduce((s, t) => s + (Number(counts[t.lessonId]) || 0), 0);
  const over = topics.find((t) => (Number(counts[t.lessonId]) || 0) > t.available);

  const save = async () => {
    setBusy(true); setError(""); setSaved(false);
    try {
      const items = topics.map((t) => ({ lessonId: t.lessonId, count: Number(counts[t.lessonId]) || 0 })).filter((x) => x.count > 0);
      await setProbationTestPlan(employeeId, items);
      setSaved(true); onSaved();
    } catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  };

  return (
    <div className="rounded-2xl border border-gray-200 p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <b className="text-sm text-gray-900">Sinov testi</b>
        <span className="text-sm text-gray-600">Jami: <b className="text-gray-900">{total}</b> ta savol</span>
      </div>
      <p className="mt-1 text-xs text-gray-500">
        Yo‘riqnoma darslaridan nechta savol tuşişini yozing. Avvalgi urinişda xato qilingan mavzulardan ko‘proq tuşadi, jami soni o‘zgarmaydi.
        Hamma mavzu böş bölsa, sinov testi boşlanmaydi: kamida bitta mavzu tanlang.
      </p>
      {topics.length === 0 && <p className="mt-3 rounded-xl bg-gray-50 px-4 py-3 text-sm text-gray-600">Test savollari bor nashr qilingan yo‘riqnoma darsi yöq. Avval «Yo‘riqnoma» bölimida darslarga test qöşing va yo‘riqnomani nashr qiling.</p>}
      <div className="mt-3 space-y-3">
        {groups.map(([dept, list]) => (
          <div key={dept}>
            <p className="mb-1.5 text-xs font-semibold text-gray-500">{dept}</p>
            <ul className="space-y-1.5">
              {list.map((t) => {
                const n = Number(counts[t.lessonId]) || 0;
                return (
                  <li key={t.lessonId} className="flex flex-wrap items-center gap-3 rounded-xl border border-gray-200 px-3 py-2 text-sm">
                    <span className="min-w-0 flex-1 font-medium text-gray-900">{t.title}</span>
                    <span className="text-xs text-gray-500">{t.available} ta savol bor</span>
                    <div className="w-20 shrink-0"><input aria-label={`${t.title}: savol soni`} className={`${inputClass} ${n > t.available ? "border-red-400" : ""}`} inputMode="numeric"
                      disabled={!canEdit} value={counts[t.lessonId] ?? ""} placeholder="0"
                      onChange={(e) => { setSaved(false); setCounts((c) => ({ ...c, [t.lessonId]: e.target.value.replace(/\D/g, "").slice(0, 3) })); }} /></div>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
      {over && <p className="mt-2 text-xs font-semibold text-red-600">«{over.title}» da faqat {over.available} ta savol bor.</p>}
      <ErrorNote message={error} />
      {canEdit && topics.length > 0 && (
        <div className="mt-3 flex items-center gap-3">
          <button type="button" className={primaryButton} disabled={busy || !!over} onClick={save}>Saqlaş</button>
          {saved && <span className="text-sm font-semibold text-green-700">Saqlandi</span>}
        </div>
      )}
    </div>
  );
}
