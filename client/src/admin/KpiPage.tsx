import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Gauge, Pencil, X } from "lucide-react";
import { clearKpiRating, getKpi, saveKpiSettings, setKpiRating, setKpiSalary, type KpiEmployee, type KpiOverview, type KpiRating, type KpiSetting } from "../services/kpiApi";
import { ErrorNote } from "./studentUi";
import { Badge, Dialog, EmptyState, inputClass, money, PageHeader, primaryButton, secondaryButton } from "./ui";

const ROLE_LABELS: Record<string, string> = {
  superadmin: "Superadmin",
  manager: "Menejer",
  examiner: "Examiner",
  teacher: "O‘qituvchi",
  author: "Savol tuzuvchi",
  warehouse: "Ombor mudiri",
  branch: "Filial",
  yurist: "Yurist",
  accountant: "Buxgalter",
  support_teacher: "Support teacher",
};

const RATINGS: { value: KpiRating; label: string; badge: string; active: string }[] = [
  { value: "good", label: "Yaxshi", badge: "bg-green-100 text-green-700", active: "border-green-600 bg-green-600 text-white" },
  { value: "average", label: "O‘rtacha", badge: "bg-amber-100 text-amber-800", active: "border-amber-500 bg-amber-500 text-white" },
  { value: "bad", label: "Yomon", badge: "bg-red-100 text-red-700", active: "border-red-600 bg-red-600 text-white" },
];

const MONTHS = ["yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avgust", "sentabr", "oktabr", "noyabr", "dekabr"];
const periodLabel = (period: string) => {
  const [year, month] = period.split("-");
  return `${MONTHS[Number(month) - 1]} ${year}`;
};
const currentPeriod = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
};
const amountOf = (setting: KpiSetting | undefined, rating: KpiRating) =>
  !setting ? 0 : rating === "good" ? setting.goodAmount : rating === "average" ? setting.averageAmount : setting.badAmount;

const autoOf = (item: KpiEmployee) => item.resultsAmount + item.eventsAmount + item.attendanceAmount;
const totalOf = (item: KpiEmployee) => item.baseSalary + (item.amount ?? 0) + autoOf(item);

export default function KpiPage() {
  const [period, setPeriod] = useState(currentPeriod());
  const [data, setData] = useState<KpiOverview | null>(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<"ratings" | "settings">("ratings");
  const [roleFilter, setRoleFilter] = useState("");
  const [rateTarget, setRateTarget] = useState<KpiEmployee | null>(null);
  const [settingTarget, setSettingTarget] = useState<KpiSetting | null>(null);

  const load = useCallback(async () => {
    try {
      setError("");
      setData(await getKpi(period));
    } catch (err) {
      setError(err instanceof Error ? err.message : "KPI yuklanmadi.");
    }
  }, [period]);

  useEffect(() => { void load(); }, [load]);

  const settingsByRole = useMemo(() => new Map((data?.settings ?? []).map((item) => [item.role, item])), [data]);
  const employees = useMemo(() => (data?.employees ?? []).filter((item) => !roleFilter || item.role === roleFilter), [data, roleFilter]);
  const summary = useMemo(() => {
    const all = data?.employees ?? [];
    return {
      total: all.length,
      rated: all.filter((item) => item.rating).length,
      good: all.filter((item) => item.rating === "good").length,
      average: all.filter((item) => item.rating === "average").length,
      bad: all.filter((item) => item.rating === "bad").length,
      payroll: all.reduce((acc, item) => acc + totalOf(item), 0),
    };
  }, [data]);

  return (
    <div className="space-y-5">
      <PageHeader
        icon={<Gauge size={22} />}
        title="KPI"
        description="Oylik + administrator KPI’si + (o‘qituvchilar uchun) natija va tadbir KPI’si = jami; xodim o‘zi ham ko‘radi. Tipografiya xodimlariga KPI berilmaydi."
        actions={<input type="month" value={period} max={currentPeriod()} onChange={(event) => event.target.value && setPeriod(event.target.value)} className={`${inputClass} w-44`} aria-label="Davr" />}
      />
      {error && <ErrorNote message={error} />}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
        {[
          ["Xodimlar", summary.total, "text-gray-900"],
          ["Baholangan", `${summary.rated} / ${summary.total}`, "text-gray-900"],
          ["Yaxshi", summary.good, "text-green-700"],
          ["O‘rtacha", summary.average, "text-amber-700"],
          ["Yomon", summary.bad, "text-red-700"],
          ["Jami to‘lov", money(summary.payroll), "text-gray-900"],
        ].map(([label, value, tone]) => (
          <div key={String(label)} className="rounded-xl border border-gray-200 bg-white p-4">
            <div className="text-xs font-semibold uppercase tracking-wide text-gray-500">{label}</div>
            <div className={`mt-1 text-2xl font-bold ${tone}`}>{value}</div>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={tab === "ratings" ? primaryButton : secondaryButton} onClick={() => setTab("ratings")}>Baholash — {periodLabel(period)}</button>
        <button type="button" className={tab === "settings" ? primaryButton : secondaryButton} onClick={() => setTab("settings")}>Rollar bo‘yicha KPI sozlamalari</button>
        {tab === "ratings" && (
          <select value={roleFilter} onChange={(event) => setRoleFilter(event.target.value)} className={`${inputClass} ml-auto w-48`} aria-label="Rol bo‘yicha">
            <option value="">Barcha rollar</option>
            {(data?.settings ?? []).map((item) => <option key={item.role} value={item.role}>{ROLE_LABELS[item.role] ?? item.role}</option>)}
          </select>
        )}
      </div>

      {tab === "ratings" ? (
        employees.length === 0 ? (
          <EmptyState icon={<Gauge size={22} />} title="Xodim topilmadi" text="Bu filtr bo‘yicha faol xodim yo‘q." />
        ) : (
          <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
            <table className="w-full min-w-[1000px] text-left text-sm">
              <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
                <tr><th className="px-4 py-3">Xodim</th><th className="px-4 py-3">Rol</th><th className="px-4 py-3">Baho</th><th className="px-4 py-3">Oylik</th><th className="px-4 py-3">KPI</th><th className="px-4 py-3">Natija / tadbir / davomat</th><th className="px-4 py-3">Jami</th><th className="px-4 py-3">Izoh</th><th className="px-4 py-3" /></tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {employees.map((employee) => {
                  const meta = RATINGS.find((item) => item.value === employee.rating);
                  return (
                    <tr key={employee.id}>
                      <td className="px-4 py-3 font-semibold text-gray-900">{employee.fullName}</td>
                      <td className="px-4 py-3 text-gray-600">{ROLE_LABELS[employee.role] ?? employee.role}</td>
                      <td className="px-4 py-3">{meta ? <Badge className={meta.badge}>{meta.label}</Badge> : <span className="text-gray-400">Baholanmagan</span>}</td>
                      <td className="px-4 py-3 text-gray-700">{money(employee.baseSalary)}</td>
                      <td className="px-4 py-3 font-semibold text-green-700">{employee.amount === null ? "—" : `+${money(employee.amount)}`}</td>
                      <td className="px-4 py-3 text-green-700" title={`Natijalar: ${money(employee.resultsAmount)} · Tadbirlar: ${money(employee.eventsAmount)} · Davomat: ${money(employee.attendanceAmount)}`}>{autoOf(employee) === 0 ? "—" : `${autoOf(employee) > 0 ? "+" : ""}${money(autoOf(employee))}`}</td>
                      <td className="px-4 py-3 font-bold text-gray-900">{money(totalOf(employee))}</td>
                      <td className="max-w-[260px] truncate px-4 py-3 text-gray-500" title={employee.note}>{employee.note || "—"}</td>
                      <td className="px-4 py-3 text-right"><button type="button" className={secondaryButton} onClick={() => setRateTarget(employee)}>{employee.rating ? "O‘zgartirish" : "Baholash"}</button></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )
      ) : (
        <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
              <tr><th className="px-4 py-3">Rol</th><th className="px-4 py-3">Yaxshi</th><th className="px-4 py-3">O‘rtacha</th><th className="px-4 py-3">Yomon</th><th className="px-4 py-3">Vazifalar</th><th className="px-4 py-3" /></tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {(data?.settings ?? []).map((setting) => (
                <tr key={setting.role}>
                  <td className="px-4 py-3 font-semibold text-gray-900">{ROLE_LABELS[setting.role] ?? setting.role}</td>
                  <td className="px-4 py-3 font-bold text-green-700">{money(setting.goodAmount)}</td>
                  <td className="px-4 py-3 font-bold text-amber-700">{money(setting.averageAmount)}</td>
                  <td className="px-4 py-3 font-bold text-red-700">{money(setting.badAmount)}</td>
                  <td className="max-w-[320px] truncate px-4 py-3 text-gray-500" title={setting.duties}>{setting.duties || "Kiritilmagan"}</td>
                  <td className="px-4 py-3 text-right"><button type="button" className={secondaryButton} onClick={() => setSettingTarget(setting)}><Pencil size={14} /> Tahrirlash</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {rateTarget && (
        <RateDialog
          key={rateTarget.id}
          employee={rateTarget}
          setting={settingsByRole.get(rateTarget.role)}
          period={period}
          onClose={() => setRateTarget(null)}
          onSaved={() => { setRateTarget(null); void load(); }}
        />
      )}
      {settingTarget && (
        <SettingsDialog key={settingTarget.role} setting={settingTarget} onClose={() => setSettingTarget(null)} onSaved={() => { setSettingTarget(null); void load(); }} />
      )}
    </div>
  );
}

function RateDialog({ employee, setting, period, onClose, onSaved }: { employee: KpiEmployee; setting?: KpiSetting; period: string; onClose: () => void; onSaved: () => void }) {
  const [rating, setRating] = useState<KpiRating | null>(employee.rating);
  const [amount, setAmount] = useState(String(employee.amount ?? ""));
  const [salary, setSalary] = useState(String(employee.baseSalary));
  const [note, setNote] = useState(employee.note);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setError("");
    try {
      await action();
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Saqlanmadi.");
      setBusy(false);
    }
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const amountValue = Number(amount);
    const salaryValue = Number(salary);
    if (!rating) return setError("Bahoni tanlang.");
    if (!Number.isInteger(amountValue) || amountValue < 0) return setError("KPI summasi butun va manfiy bo‘lmagan son bo‘lsin.");
    if (!Number.isInteger(salaryValue) || salaryValue < 0) return setError("Oylik butun va manfiy bo‘lmagan son bo‘lsin.");
    void run(async () => {
      await setKpiSalary({ userId: employee.id, period, baseSalary: salaryValue });
      await setKpiRating({ userId: employee.id, period, rating, amount: amountValue, note });
    });
  };

  return (
    <Dialog title={employee.fullName} description={`${ROLE_LABELS[employee.role] ?? employee.role} · ${periodLabel(period)}`} onClose={onClose} onSubmit={submit}>
      <div className="grid grid-cols-3 gap-2">
        {RATINGS.map((item) => (
          <button key={item.value} type="button" onClick={() => { setRating(item.value); setAmount(String(amountOf(setting, item.value))); }} className={`rounded-xl border px-3 py-3 text-center text-sm font-semibold transition ${rating === item.value ? item.active : "border-gray-200 bg-white text-gray-700 hover:border-gray-400"}`}>
            {item.label}
            <span className="mt-0.5 block text-xs font-normal opacity-80">{money(amountOf(setting, item.value))}</span>
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="mb-1 block text-sm font-semibold text-gray-700">Asosiy oylik (so‘m)</span>
          <input type="number" min={0} step={1} value={salary} onChange={(event) => setSalary(event.target.value)} className={inputClass} />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-semibold text-gray-700">KPI summasi (so‘m)</span>
          <input type="number" min={0} step={1} value={amount} onChange={(event) => setAmount(event.target.value)} className={inputClass} placeholder="Bahoni tanlang" />
        </label>
      </div>
      <p className="text-sm text-gray-600">Jami to‘lov: <b className="text-gray-900">{money((Number(salary) || 0) + (Number(amount) || 0) + autoOf(employee))}</b>{autoOf(employee) !== 0 && <span className="text-gray-500"> (natija/tadbir KPI {money(autoOf(employee))} bilan)</span>}</p>
      <label className="block">
        <span className="mb-1 block text-sm font-semibold text-gray-700">Izoh</span>
        <textarea value={note} maxLength={1000} rows={3} onChange={(event) => setNote(event.target.value)} className={`${inputClass} h-auto py-2`} placeholder="Nega shu baho qo‘yildi (ixtiyoriy)" />
      </label>
      {error && <ErrorNote message={error} />}
      <div className="flex items-center justify-between gap-2 pt-1">
        {employee.rating ? <button type="button" disabled={busy} className="text-sm font-semibold text-red-600 hover:underline disabled:opacity-50" onClick={() => void run(() => clearKpiRating(employee.id, period))}>Bahoni olib tashlash</button> : <span />}
        <div className="flex gap-2">
          <button type="button" className={secondaryButton} onClick={onClose}><X size={14} /> Bekor</button>
          <button type="submit" disabled={busy} className={primaryButton}>Saqlash</button>
        </div>
      </div>
    </Dialog>
  );
}

function SettingsDialog({ setting, onClose, onSaved }: { setting: KpiSetting; onClose: () => void; onSaved: () => void }) {
  const [good, setGood] = useState(String(setting.goodAmount));
  const [average, setAverage] = useState(String(setting.averageAmount));
  const [bad, setBad] = useState(String(setting.badAmount));
  const [duties, setDuties] = useState(setting.duties);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const [goodAmount, averageAmount, badAmount] = [good, average, bad].map(Number);
    if (![goodAmount, averageAmount, badAmount].every((value) => Number.isInteger(value) && value >= 0)) return setError("Summalar butun va manfiy bo‘lmagan son bo‘lsin.");
    if (!(goodAmount >= averageAmount && averageAmount >= badAmount)) return setError("Summalar “yaxshi ≥ o‘rtacha ≥ yomon” tartibida bo‘lsin.");
    setBusy(true);
    setError("");
    try {
      await saveKpiSettings(setting.role, { goodAmount, averageAmount, badAmount, duties });
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Saqlanmadi.");
      setBusy(false);
    }
  };

  const field = (label: string, value: string, set: (value: string) => void) => (
    <label className="block">
      <span className="mb-1 block text-sm font-semibold text-gray-700">{label}</span>
      <input type="number" min={0} step={1} value={value} onChange={(event) => set(event.target.value)} className={inputClass} />
    </label>
  );

  return (
    <Dialog title={`${ROLE_LABELS[setting.role] ?? setting.role} — KPI sozlamasi`} description="Yangi summalar keyingi qo‘yiladigan baholarga ta’sir qiladi; allaqachon qo‘yilgan baholar o‘zgarmaydi." onClose={onClose} onSubmit={submit}>
      <div className="grid grid-cols-3 gap-3">
        {field("Yaxshi (so‘m)", good, setGood)}
        {field("O‘rtacha (so‘m)", average, setAverage)}
        {field("Yomon (so‘m)", bad, setBad)}
      </div>
      <label className="block">
        <span className="mb-1 block text-sm font-semibold text-gray-700">Shu rol vazifalari / baholash mezoni</span>
        <textarea value={duties} maxLength={3000} rows={6} onChange={(event) => setDuties(event.target.value)} className={`${inputClass} h-auto py-2`} placeholder="Masalan: har kuni davomatni yuritish; to‘lovlarni o‘z vaqtida qayd etish…" />
      </label>
      {error && <ErrorNote message={error} />}
      <div className="flex justify-end gap-2">
        <button type="button" className={secondaryButton} onClick={onClose}>Bekor</button>
        <button type="submit" disabled={busy} className={primaryButton}>Saqlash</button>
      </div>
    </Dialog>
  );
}
