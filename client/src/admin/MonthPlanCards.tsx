import { useEffect, useState } from "react";
import { getMonthPlan, type MonthPlan } from "../services/academicApi";
import { getMyKpiHistory, type KpiHistoryItem } from "../services/kpiApi";
import { getUserRole } from "../services/auth";
import { formatIsoDate } from "../services/dates";
import { Dialog, money } from "./ui";

const num = (value: number) => new Intl.NumberFormat("uz-UZ").format(Math.round(value));

function Card({ value, label, tone = "text-gray-900", onClick }: { value: string; label: string; tone?: string; onClick?: () => void }) {
  const body = (
    <>
      <p className={`text-2xl font-bold tabular-nums ${tone}`}>{value}</p>
      <p className="mt-1 text-sm text-gray-500">{label}</p>
    </>
  );
  const cls = "rounded-2xl border border-gray-200 bg-white px-5 py-4 text-left";
  return onClick
    ? <button type="button" onClick={onClick} className={`${cls} transition hover:border-green-300 hover:bg-green-50/40`}>{body}</button>
    : <div className={cls}>{body}</div>;
}

/**
 * Moliya tepasidagi 4 ta karta: oylik reja (guruhlardagi hamma o'quvchining kelishilgan to'lovi), rejadan yig'ilgani
 * (foiz shu summadan chiqadi),
 * bajarilgan foiz va mukofot (KPI). Mukofotni bosganda KPI tarixi ochiladi. `refreshKey` o'zgarsa qayta yuklanadi.
 */
export default function MonthPlanCards({ refreshKey }: { refreshKey: number }) {
  const [data, setData] = useState<MonthPlan | null>(null);
  const [history, setHistory] = useState<KpiHistoryItem[] | null>(null);
  const [open, setOpen] = useState(false);
  const isAccountant = getUserRole() === "accountant";

  useEffect(() => {
    let alive = true;
    getMonthPlan().then((result) => { if (alive) setData(result); }).catch(() => { if (alive) setData(null); });
    return () => { alive = false; };
  }, [refreshKey]);

  async function showHistory() {
    if (!data) return;
    setOpen(true);
    setHistory(null);
    try { setHistory(await getMyKpiHistory(data.month)); } catch { setHistory([]); }
  }

  if (!data) return null;
  const done = data.percent >= 100;
  return (
    <>
      <div className="mb-4 grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Card value={num(data.plan)} label="Oylik plan" />
        <Card value={num(data.collected)} label="Yig'ilgan" tone="text-green-700" />
        <Card value={`${data.percent.toFixed(1)}%`} label="Bajarilgan" tone={done ? "text-green-700" : "text-gray-900"} />
        <Card value={num(data.reward)} label="Mukofot" onClick={isAccountant ? () => void showHistory() : undefined} />
      </div>
      {open && (
        <Dialog title="KPI tarixi" onClose={() => setOpen(false)}>
          <p className="text-sm text-gray-500">{data.month} · jami {money(data.reward)}</p>
          {history === null ? (
            <p className="py-6 text-center text-sm text-gray-500">Yuklanmoqda…</p>
          ) : history.length === 0 ? (
            <p className="py-6 text-center text-sm text-gray-500">Bu oyda KPI yozuvi yöq.</p>
          ) : (
            <ul className="max-h-[50vh] divide-y divide-gray-100 overflow-y-auto">
              {history.map((item, index) => (
                <li key={`${item.at}-${index}`} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                  <span className="min-w-0">
                    <b className="block truncate text-gray-900">{item.source}</b>
                    <span className="block truncate text-xs text-gray-500">{item.detail} · {formatIsoDate(item.at)}</span>
                  </span>
                  <b className={`shrink-0 tabular-nums ${item.amount < 0 ? "text-red-600" : "text-green-700"}`}>{item.amount > 0 ? "+" : ""}{num(item.amount)}</b>
                </li>
              ))}
            </ul>
          )}
        </Dialog>
      )}
    </>
  );
}
