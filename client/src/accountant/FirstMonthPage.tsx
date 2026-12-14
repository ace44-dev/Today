import { useCallback, useEffect, useState } from "react";
import { CalendarClock, Check, RefreshCw } from "lucide-react";
import { getFirstMonthPending, setFirstMonthFee, type FirstMonthRow } from "../services/academicApi";
import { formatIsoDate } from "../services/dates";
import { Badge, EmptyState, PageHeader, inputClass, money, primaryButton, secondaryButton } from "../admin/ui";
import { ErrorNote } from "../admin/studentUi";
import MoneyInput from '../components/MoneyInput';

const keyOf = (row: FirstMonthRow) => `${row.groupId}:${row.studentId}`;

/**
 * Birinchi oy: o'quvchi dars boshlagan kundan oy oxirigacha qancha to'lashini moliyachi kiritadi.
 * Tizim darslar (jadval bo'lmasa kunlar) ulushi bo'yicha summa taklif qiladi. Ikkinchi oydan to'liq oylik narx.
 */
export default function FirstMonthPage() {
  const [rows, setRows] = useState<FirstMonthRow[] | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      const next = await getFirstMonthPending();
      setRows(next);
      setValues(Object.fromEntries(next.map((row) => [keyOf(row), String(row.suggestion.amount)])));
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Ro‘yxatni yuklab bo‘lmadi."); setRows([]); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  async function save(row: FirstMonthRow) {
    const key = keyOf(row);
    const amount = Number(values[key]);
    if (!Number.isFinite(amount) || amount < 0 || amount > row.monthlyFee) { setError(`Summa 0 dan ${money(row.monthlyFee)} gacha bo‘lishi kerak.`); return; }
    setBusy(key); setError("");
    try {
      await setFirstMonthFee({ studentId: row.studentId, groupId: row.groupId, amount });
      setRows((current) => current?.filter((item) => keyOf(item) !== key) ?? current);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Saqlab bo‘lmadi."); }
    finally { setBusy(""); }
  }

  return (
    <div className="admin-page">
      <PageHeader
        icon={<CalendarClock size={24} />}
        title="Birinchi oy"
        description="O‘quvchi dars boshlagan kundan oy oxirigacha to‘laydigan summani tasdiqlang. Ikkinchi oydan to‘liq oylik narx avtomatik hisoblanadi."
        actions={<button type="button" className={secondaryButton} onClick={() => void load()}><RefreshCw size={16} />Yangilash</button>}
      />
      <ErrorNote message={error} />
      <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white">
        {rows === null ? <p className="p-8 text-center text-sm text-gray-500">Yuklanmoqda…</p>
          : rows.length === 0 ? <EmptyState icon={<Check size={30} />} title="Hammasi kiritilgan" text="Birinchi oy summasi kutayotgan o‘quvchi yo‘q. Yangi guruhga qo‘yilganlar shu yerda paydo bo‘ladi." />
          : <ul className="divide-y divide-gray-100">
            {rows.map((row) => {
              const key = keyOf(row);
              const { suggestion } = row;
              return <li key={key} className="grid gap-3 px-5 py-4 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2"><b className="text-gray-900">{row.fullName}</b><Badge className="bg-gray-100 text-gray-600">{row.groupName}</Badge></div>
                  <p className="mt-1 text-sm text-gray-700">
                    {row.firstLessonAt ? `Birinchi dars: ${formatIsoDate(row.firstLessonAt)}` : `Guruhga qo‘shilgan: ${formatIsoDate(row.joinedAt)} (birinchi dars hali bo‘lmagan)`}
                    {" · "}oylik narx {money(row.monthlyFee)}
                  </p>
                  <p className="mt-0.5 text-xs text-gray-500">
                    Taklif: {money(suggestion.amount)} — oyning {suggestion.total} {suggestion.basis === "lessons" ? "darsidan" : "kunidan"} {suggestion.remaining} tasi qoladi.
                    {suggestion.basis === "days" && " Guruh jadvali kiritilmagan, shuning uchun kunlar bo‘yicha."}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <MoneyInput className={`${inputClass} w-40`} min={0} max={row.monthlyFee} value={values[key] ?? ""} aria-label={`${row.fullName} birinchi oy summasi`}
                    onChange={(event) => setValues((current) => ({ ...current, [key]: event.target.value }))} />
                  <button type="button" className={primaryButton} disabled={busy === key} onClick={() => void save(row)}><Check size={16} />{busy === key ? "Saqlanmoqda…" : "Tasdiqlash"}</button>
                </div>
              </li>;
            })}
          </ul>}
      </div>
    </div>
  );
}
