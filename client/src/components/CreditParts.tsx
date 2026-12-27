import type { ReactNode } from "react";
import { money } from "../admin/ui";
import { EVENT_LABEL, type CreditCriterion, type CreditLoan } from "../services/creditsApi";

const when = (value: string | null) => (value ? new Date(value).toLocaleString("uz-UZ", { dateStyle: "short", timeStyle: "short" }) : "—");

/** Avans mezonlari: har biridan o'tdimi va nima uchun. */
export function CriteriaList({ criteria }: { criteria: CreditCriterion[] }) {
  return (
    <ul className="space-y-2">
      {criteria.map((c) => (
        <li key={c.key} className="flex items-start gap-3 text-sm">
          <span className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full text-xs font-bold ${c.ok === null ? "bg-gray-100 text-gray-400" : c.ok ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"}`}>
            {c.ok === null ? "–" : c.ok ? "✓" : "✕"}
          </span>
          <span><b className="font-medium text-gray-800">{c.label}</b><br /><small className="text-gray-500">{c.detail}</small></span>
        </li>
      ))}
    </ul>
  );
}

/** Qaytarish jadvali: har oy qancha ushlanishi va allaqachon ushlangani. */
export function LoanProgress({ loan }: { loan: CreditLoan }) {
  const percent = loan.amount > 0 ? Math.min(100, Math.round((loan.repaid / loan.amount) * 100)) : 0;
  return (
    <div className="text-sm">
      <div className="flex justify-between text-gray-600"><span>To‘langan: <b className="text-gray-900">{money(loan.repaid)}</b></span><span>Qolgan: <b className="text-gray-900">{money(Math.max(0, loan.amount - loan.repaid))}</b></span></div>
      <div className="mt-1 h-2 overflow-hidden rounded-full bg-gray-100"><div className="h-full rounded-full bg-green-500" style={{ width: `${percent}%` }} /></div>
      {loan.firstMonth && <small className="mt-1 block text-gray-500">{loan.months} oy, {loan.firstMonth} dan boshlab oylikdan ushlanadi</small>}
    </div>
  );
}

export function LoanHistory({ events }: { events: CreditLoan["events"] }): ReactNode {
  if (!events.length) return null;
  return (
    <ol className="mt-2 space-y-1 border-l-2 border-gray-100 pl-3 text-xs text-gray-600">
      {events.map((event, index) => (
        <li key={index}><b>{EVENT_LABEL[event.action] ?? event.action}</b>{event.actorName ? ` · ${event.actorName}` : ""} · {when(event.at)}{event.note ? ` — ${event.note}` : ""}</li>
      ))}
    </ol>
  );
}
