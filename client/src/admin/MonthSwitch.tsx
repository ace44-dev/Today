import { ChevronLeft, ChevronRight } from "lucide-react";
import { currentMonth, monthLabel, shiftMonth } from "./monthPeriod";


/** Oy tanlash: ‹ Dekabr 2026 ›. Kelajak oyga o'tib bo'lmaydi. */
export default function MonthSwitch({ value, onChange }: { value: string; onChange: (period: string) => void }) {
  const isNow = value >= currentMonth();
  return (
    <div className="inline-flex items-center gap-1 rounded-xl border border-gray-200 bg-white p-1">
      <button type="button" aria-label="Oldingi oy" onClick={() => onChange(shiftMonth(value, -1))} className="grid h-9 w-9 place-items-center rounded-lg text-gray-600 hover:bg-gray-100"><ChevronLeft size={18} /></button>
      <span className="min-w-36 text-center text-sm font-bold text-gray-900">{monthLabel(value)}</span>
      <button type="button" aria-label="Keyingi oy" disabled={isNow} onClick={() => onChange(shiftMonth(value, 1))} className="grid h-9 w-9 place-items-center rounded-lg text-gray-600 hover:bg-gray-100 disabled:opacity-30 disabled:hover:bg-transparent"><ChevronRight size={18} /></button>
    </div>
  );
}
