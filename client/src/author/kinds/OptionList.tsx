import { Plus, Trash2 } from "lucide-react";
import { inputClass } from "../../admin/ui";

const letter = (i: number) => String.fromCharCode(65 + i);

/** Variantlar ro'yxati: variantli (bitta, radio) va bir nechta to'g'ri variantli (checkbox) savollar uchun umumiy. */
export default function OptionList({ options, mode, group, isCorrect, onPick, onChange, onRemove }: {
  options: string[]; mode: "radio" | "checkbox"; group: string;
  isCorrect: (index: number) => boolean; onPick: (index: number) => void;
  onChange: (options: string[]) => void; onRemove: (index: number) => void;
}) {
  return (
    <div className="au-options">
      {options.map((option, i) => (
        <div key={i} className={`au-option${isCorrect(i) ? " is-correct" : ""}`}>
          <input type={mode} name={mode === "radio" ? `correct-${group}` : undefined} checked={isCorrect(i)} onChange={() => onPick(i)} aria-label={`${letter(i)} to‘g‘ri javob`} title="To‘g‘ri javob" />
          <span>{letter(i)}</span>
          <input className={inputClass} maxLength={400} value={option} onChange={(e) => onChange(options.map((o, j) => (j === i ? e.target.value : o)))} placeholder={`${letter(i)} variant`} aria-label={`${letter(i)} variant`} />
          {options.length > 2 && <button type="button" className="au-icon-btn" aria-label="Variantni olib tashlash" onClick={() => onRemove(i)}><Trash2 size={14} /></button>}
        </div>
      ))}
      {options.length < 6 && <button type="button" className="au-add-option" onClick={() => onChange([...options, ""])}><Plus size={14} /> Variant qo‘shish</button>}
    </div>
  );
}
