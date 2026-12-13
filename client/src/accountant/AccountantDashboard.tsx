import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Download, Plus, RefreshCw, Users, Wallet } from "lucide-react";
import {
  getDebtsPage,
  getFinanceSummary,
  getPaymentsPage,
  type DebtItem,
  type DebtReport,
  type FinanceMonth,
  type Payment,
  type PaymentMethod,
} from "../services/academicApi";
import { isModuleSubdomain } from "../services/subdomains";
import { downloadFinanceReport } from "../services/financeReport";
import { ErrorNote } from "../admin/studentUi";
import MyKpiCard from '../results/MyKpiCard';
import { EmptyState, money, secondaryButton, primaryButton } from "../admin/ui";

const METHOD_LABEL: Record<PaymentMethod, string> = { cash: "Naqd", card: "Karta", transfer: "O‘tkazma" };
const MONTH_NAMES = ["yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avgust", "sentabr", "oktabr", "noyabr", "dekabr"];

/** Mahalliy sana (UTC emas): tunda "bugun" bir kunga adashmasin. */
const localIso = (date = new Date()) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
const monthName = (key: string) => MONTH_NAMES[Number(key.slice(5, 7)) - 1] ?? key;
const timeOf = (iso: string) => (iso.length > 10 ? new Date(iso).toLocaleTimeString("uz-UZ", { hour: "2-digit", minute: "2-digit" }) : "");

interface Data {
  todayPayments: Payment[];
  todayCount: number;
  todayAmount: number;
  debtTop: DebtItem[];
  debtTotals: DebtReport["totals"];
  months: FinanceMonth[];
}

function Delta({ now, prev }: { now: number; prev: number }) {
  if (prev <= 0) return <span className="text-xs text-gray-400">O‘tgan oy bilan taqqoslab bo‘lmaydi</span>;
  const pct = Math.round(((now - prev) / prev) * 100);
  const up = pct >= 0;
  return <span className={`text-xs font-semibold ${up ? "text-green-700" : "text-red-600"}`}>{up ? "▲" : "▼"} {Math.abs(pct)}% o‘tgan oyga nisbatan</span>;
}

function Kpi({ label, value, note, tone = "text-gray-900" }: { label: string; value: string; note: React.ReactNode; tone?: string }) {
  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-5">
      <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">{label}</p>
      <p className={`mt-2 text-2xl font-bold tabular-nums ${tone}`}>{value}</p>
      <p className="mt-1 min-h-[1.25rem] text-xs text-gray-500">{note}</p>
    </div>
  );
}

/** Buxgalter "Bugun" ekrani: bugungi tushum, oylik natija, qarz va eng katta qarzdorlar. */
export default function AccountantDashboard() {
  const base = isModuleSubdomain("accountant") ? "" : "/accountant";
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const today = localIso();
      const [payments, debts, summary] = await Promise.all([
        getPaymentsPage({ from: today, to: today, page: 1, pageSize: 8 }),
        getDebtsPage({ page: 1, pageSize: 5 }),
        getFinanceSummary(6),
      ]);
      setData({
        todayPayments: payments.items,
        todayCount: payments.total,
        todayAmount: payments.totalAmount,
        debtTop: debts.items,
        debtTotals: debts.totals,
        months: summary.months,
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Ma’lumotni yuklab bo‘lmadi.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function exportMonth() {
    setExporting(true);
    setError("");
    try {
      const today = localIso();
      await downloadFinanceReport(`${today.slice(0, 7)}-01`, today);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Hisobotni tayyorlab bo‘lmadi.");
    } finally {
      setExporting(false);
    }
  }

  const currentKey = localIso().slice(0, 7);
  const sorted = data ? [...data.months].sort((a, b) => b.month.localeCompare(a.month)) : [];
  const current = sorted.find((item) => item.month === currentKey);
  const previous = sorted.find((item) => item.month < currentKey);
  const income = current?.income ?? 0;
  const spent = (current?.expenses ?? 0) + (current?.bookSpend ?? 0);
  const balance = income - spent;
  const chart = [...sorted].reverse();
  const peak = Math.max(1, ...chart.flatMap((item) => [item.income, item.expenses + item.bookSpend]));

  return (
    <div className="space-y-6">
      <MyKpiCard />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-gray-900">Bugungi holat</h2>
          <p className="text-sm text-gray-500">Tushum, qarz va xarajatlar bir qarashda.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={secondaryButton} onClick={() => void load()} disabled={loading}><RefreshCw size={16} className={loading ? "animate-spin" : ""} />Yangilash</button>
          <button type="button" className={secondaryButton} onClick={() => void exportMonth()} disabled={exporting} title="Shu oyning boshidan bugungacha"><Download size={16} />{exporting ? "Tayyorlanmoqda…" : "Excel (shu oy)"}</button>
          <Link to={`${base}/finance?add=payment`} className={`${primaryButton} whitespace-nowrap`}><Plus size={16} />To‘lov qabul qilish</Link>
        </div>
      </div>

      {error && <ErrorNote message={error} />}

      {!data && !error ? (
        <div className="rounded-2xl border border-gray-200 bg-white p-10 text-center text-sm text-gray-500" role="status">Yuklanmoqda…</div>
      ) : data && (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Kpi label="Bugungi tushum" value={money(data.todayAmount)} note={`${data.todayCount} ta to‘lov`} tone="text-green-700" />
            <Kpi label={`${monthName(currentKey)} tushumi`} value={money(income)} note={<Delta now={income} prev={previous?.income ?? 0} />} />
            <Kpi label="Jami qarz" value={money(data.debtTotals.debt)} note={`${data.debtTotals.students} ta qarzdor o‘quvchi`} tone={data.debtTotals.debt > 0 ? "text-red-600" : "text-gray-900"} />
            <Kpi label={`${monthName(currentKey)} balansi`} value={money(balance)} note={`Xarajat va kitoblar: ${money(spent)}`} tone={balance >= 0 ? "text-green-700" : "text-red-600"} />
          </div>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-5">
            <section className="rounded-2xl border border-gray-200 bg-white p-5 xl:col-span-3" aria-label="Oxirgi oylar">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-gray-900">Oxirgi {chart.length} oy</h3>
                <div className="flex items-center gap-4 text-xs text-gray-500">
                  <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm bg-green-600" />Tushum</span>
                  <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm bg-amber-500" />Xarajat</span>
                </div>
              </div>
              {chart.length === 0 ? (
                <EmptyState icon={<Wallet size={34} />} title="Ma’lumot yo‘q" text="Hali tushum yoki xarajat kiritilmagan." />
              ) : (
                <div className="mt-5 flex h-48 items-end gap-3">
                  {chart.map((item) => {
                    const out = item.expenses + item.bookSpend;
                    return (
                      <div key={item.month} className="flex h-full flex-1 flex-col justify-end gap-2" title={`${item.month}: tushum ${money(item.income)}, xarajat ${money(out)}`}>
                        <div className="flex flex-1 items-end justify-center gap-1">
                          <div className="w-full max-w-[22px] rounded-t bg-green-600" style={{ height: `${Math.max(2, (item.income / peak) * 100)}%` }} />
                          <div className="w-full max-w-[22px] rounded-t bg-amber-500" style={{ height: `${Math.max(2, (out / peak) * 100)}%` }} />
                        </div>
                        <span className="text-center text-xs font-medium text-gray-500">{monthName(item.month).slice(0, 3)}</span>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            <section className="rounded-2xl border border-gray-200 bg-white xl:col-span-2" aria-label="Bugungi to‘lovlar">
              <div className="flex items-center justify-between px-5 pt-5">
                <h3 className="font-bold text-gray-900">Bugungi to‘lovlar</h3>
                <Link to={`${base}/finance`} className="flex items-center gap-1 text-xs font-semibold text-green-700 hover:underline">Hammasi<ArrowRight size={14} /></Link>
              </div>
              {data.todayPayments.length === 0 ? (
                <EmptyState icon={<Wallet size={34} />} title="Bugun to‘lov yo‘q" text="Birinchi to‘lov qabul qilingach shu yerda ko‘rinadi." />
              ) : (
                <ul className="mt-3 divide-y divide-gray-100 px-5 pb-3">
                  {data.todayPayments.map((payment) => (
                    <li key={payment.id} className="flex items-center justify-between gap-3 py-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-gray-900">{payment.studentName}</p>
                        <p className="truncate text-xs text-gray-500">{[payment.groupName, METHOD_LABEL[payment.method], timeOf(payment.paidAt)].filter(Boolean).join(" · ")}</p>
                      </div>
                      <b className="shrink-0 text-sm tabular-nums text-green-700">+{money(payment.amount)}</b>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          <section className="overflow-hidden rounded-2xl border border-gray-200 bg-white" aria-label="Eng katta qarzdorlar">
            <div className="flex items-center justify-between px-5 pt-5">
              <h3 className="font-bold text-gray-900">Eng katta qarzdorlar</h3>
              <Link to={`${base}/finance?tab=debts`} className="flex items-center gap-1 text-xs font-semibold text-green-700 hover:underline">Hammasi<ArrowRight size={14} /></Link>
            </div>
            {data.debtTop.length === 0 ? (
              <EmptyState icon={<Users size={34} />} title="Qarzdor yo‘q" text="Faol guruhlardagi barcha o‘quvchilar to‘lovi joyida." />
            ) : (
              <div className="mt-3 overflow-x-auto">
                <table className="w-full min-w-[560px] text-left text-sm">
                  <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
                    <tr><th className="px-5 py-3">O‘quvchi</th><th className="px-5 py-3">Guruh</th><th className="px-5 py-3 text-right">Kutilgan</th><th className="px-5 py-3 text-right">To‘langan</th><th className="px-5 py-3 text-right">Qarz</th></tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {data.debtTop.map((item) => (
                      <tr key={item.studentId}>
                        <td className="px-5 py-3"><p className="font-semibold text-gray-900">{item.fullName}</p><p className="text-xs text-gray-500">{item.phone || item.parentPhone || "—"}</p></td>
                        <td className="px-5 py-3 text-gray-600">{item.groups}</td>
                        <td className="px-5 py-3 text-right tabular-nums text-gray-600">{money(item.expected)}</td>
                        <td className="px-5 py-3 text-right tabular-nums text-gray-600">{money(item.paid)}</td>
                        <td className="px-5 py-3 text-right font-bold tabular-nums text-red-600">{money(item.debt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
