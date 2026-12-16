import { inputClass } from "../../admin/ui";
import type { KindFieldsProps } from "./types";

/** Qisqa javob va bo'sh joyni to'ldirish: savol matnida `___` yozilsa, o'sha joyga javob yoziladi. */
export default function ShortFields({ question, set }: KindFieldsProps) {
  return (
    <>
      <input className={inputClass} maxLength={400} value={question.answer ?? ""} onChange={(e) => set({ answer: e.target.value })} placeholder="Töğri javob (aniq matn)" aria-label="Töğri javob" />
      <p className="au-hint">Bir neçta töğri yoziliş bölsa, <code>|</code> bilan ajrating: <code>color|colour</code>. Savol matnida <code>___</code> yozsangiz, böş joy çiqadi.</p>
    </>
  );
}
