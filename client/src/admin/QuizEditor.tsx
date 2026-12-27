import { Plus, Trash2 } from "lucide-react";
import type { QuizQuestion } from "../services/hrApi";
import { inputClass, secondaryButton } from "./ui";

/** Test savollari muharriri: savol matni, 2–6 variant, to'g'ri javob (radio). Dars testi va yakuniy imtihon uchun. */
export default function QuizEditor({ value, onChange, max, addLabel = "Savol qöşiş" }: {
  value: QuizQuestion[]; onChange: (next: QuizQuestion[]) => void; max: number; addLabel?: string;
}) {
  const update = (index: number, patch: Partial<QuizQuestion>) => onChange(value.map((q, i) => (i === index ? { ...q, ...patch } : q)));
  const remove = (index: number) => onChange(value.filter((_, i) => i !== index));
  const add = () => onChange([...value, { text: "", options: ["", "", "", ""], correct: 0 }]);

  return (
    <div className="space-y-3">
      {value.map((q, i) => (
        <fieldset key={i} className="rounded-xl border border-gray-200 bg-gray-50/60 p-3">
          <div className="flex items-start gap-2">
            <span className="mt-2 w-6 shrink-0 text-sm font-bold text-gray-500">{i + 1}.</span>
            <textarea aria-label={`${i + 1}-savol matni`} className={`${inputClass} min-h-16 flex-1`} value={q.text} maxLength={1000}
              onChange={(e) => update(i, { text: e.target.value })} placeholder="Savol matni" />
            <button type="button" aria-label={`${i + 1}-savolni öçiriş`} onClick={() => remove(i)} className="rounded-lg p-2 text-red-600 hover:bg-red-50"><Trash2 size={15} /></button>
          </div>
          <div className="mt-2 space-y-1.5 pl-8">
            {q.options.map((option, j) => (
              <div key={j} className="flex items-center gap-2">
                <input type="radio" name={`quiz-${i}`} aria-label={`${j + 1}-variant tö‘g‘ri`} checked={q.correct === j} onChange={() => update(i, { correct: j })} className="accent-green-700" />
                <input aria-label={`${j + 1}-variant`} className={`${inputClass} !py-1.5 flex-1`} value={option} maxLength={300}
                  onChange={(e) => update(i, { options: q.options.map((o, k) => (k === j ? e.target.value : o)) })} placeholder={`${j + 1}-variant`} />
                {q.options.length > 2 && (
                  <button type="button" aria-label="Variantni öçiriş" className="rounded-lg p-1.5 text-gray-500 hover:bg-gray-100"
                    onClick={() => update(i, { options: q.options.filter((_, k) => k !== j), correct: q.correct === j ? 0 : q.correct > j ? q.correct - 1 : q.correct })}>
                    <Trash2 size={13} />
                  </button>
                )}
              </div>
            ))}
            {q.options.length < 6 && (
              <button type="button" className="text-xs font-semibold text-green-700 hover:underline" onClick={() => update(i, { options: [...q.options, ""] })}>+ Variant</button>
            )}
            <p className="text-xs text-gray-500">Tö‘g‘ri javobni doiraça bilan belgilang.</p>
          </div>
        </fieldset>
      ))}
      {value.length < max && <button type="button" onClick={add} className={secondaryButton}><Plus size={15} />{addLabel}</button>}
    </div>
  );
}
