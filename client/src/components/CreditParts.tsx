import type { ReactNode } from "react";
import { money } from "../admin/ui";
import { EVENT_LABEL, type CreditLoan, type CreditScorePart } from "../services/creditsApi";

const when = (value: string | null) => (value ? new Date(value).toLocaleString("uz-UZ", { dateStyle: "short", timeStyle: "short" }) : "—");

/** Ball tarkibi: har ko'rsatkich qancha ball berganini va nima uchunligini ko'rsatadi. */
export function ScoreParts({ parts }: { parts: CreditScorePart[] }) {
  return (
    <ul className="space-y-2">
      {parts.map((part) => (
        <li key={part.key} className="text-sm">
          <div className="flex items-center justify-between gap-3">
            <span className="font-medium text-gray-800">{part.label} <small className="text-gray-400">(og‘irligi {part.weight})</small></span>
            <b className={part.value === null ? "text-gray-400" : "text-gray-900"}>{part.value === null ? "ma’lumot yöq" : `${Math.round(part.value * 100)}%`}</b>
          </div>
          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-gray-100">
            <div className="h-full rounded-full bg-green-500" style={{ width: `${part.value === null ? 0 : Math.round(part.value * 100)}%` }} />
          </div>
          <small className="text-gray-500">{part.detail}</small>
        </li>
      ))}
    </ul>
  );
}

export function ScoreBadge({ score, minScore }: { score: number | null; minScore?: number }) {
  if (score === null) return <span className="text-gray-400">—</span>;
  const ok = minScore === undefined || score >= minScore;
  return <b className={ok ? "text-green-700" : "text-red-600"}>{score}</b>;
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
