import OptionList from "./OptionList";
import type { KindFieldsProps } from "./types";

const PRESETS = [
  { label: "True / False / Not Given", options: ["True", "False", "Not Given"] },
  { label: "Yes / No / Not Given", options: ["Yes", "No", "Not Given"] },
];

/** Variantli savol: bitta to'g'ri javob. Tayyor to'plamlar (T/F/NG) va "hamma savolga qo'llash" (moslashtirish uchun). */
export default function McqFields({ question, set, group, onApplyOptions }: KindFieldsProps) {
  const options = question.options ?? [];
  const correct = question.correctIndex;
  const same = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => x === b[i]);
  return (
    <>
      <div className="au-presets" role="group" aria-label="Tayyor variantlar">
        {PRESETS.map((preset) => (
          <button key={preset.label} type="button" className={same(options, preset.options) ? "is-on" : ""} onClick={() => set({ options: preset.options, correctIndex: correct !== null && correct < preset.options.length ? correct : null })}>{preset.label}</button>
        ))}
        {onApplyOptions && options.every((o) => o.trim()) && options.length >= 2 && (
          <button type="button" title="Moslashtirish (matching): bir xil ro‘yxatdan har savolga to‘g‘risini tanlash" onClick={() => onApplyOptions(options)}>Bu variantlarni bo‘limdagi hamma savolga qo‘llash</button>
        )}
      </div>
      <OptionList options={options} mode="radio" group={group} isCorrect={(i) => correct === i} onPick={(i) => set({ correctIndex: i })}
        onChange={(next) => set({ options: next })}
        onRemove={(i) => set({ options: options.filter((_, j) => j !== i), correctIndex: correct === null || correct === i ? null : correct > i ? correct - 1 : correct })} />
    </>
  );
}
