import { inputClass } from "../../admin/ui";
import type { KindFieldsProps } from "./types";

/** Qisqa javob va bo'sh joyni to'ldirish: savol matnida `___` yozilsa, o'sha joyga javob yoziladi. */
export default function ShortFields({ question, set }: KindFieldsProps) {
  return (
    <>
      <input className={inputClass} maxLength={400} value={question.answer ?? ""} onChange={(e) => set({ answer: e.target.value })} placeholder="To‘g‘ri javob (aniq matn)" aria-label="To‘g‘ri javob" />
      <p className="au-hint">Bir nechta to‘g‘ri yozilish bo‘lsa, <code>|</code> bilan ajrating: <code>color|colour</code>. Savol matnida <code>___</code> yozsangiz, bo‘sh joy chiqadi.</p>
    </>
  );
}
