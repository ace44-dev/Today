import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { ChevronLeft, ChevronRight, UserCheck } from "lucide-react";
import { awardRetention, getRetention, saveRetentionConfig, type RetentionConfig, type RetentionResult, type RetentionStatus, type RetentionView } from "../services/kpiApi";
import { getAdminUser } from "../services/auth";
import { ErrorNote } from "./studentUi";
import { Badge, EmptyState, inputClass, money, PageHeader, primaryButton } from "./ui";
import MoneyInput from "../components/MoneyInput";

const MONTHS = ["yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avgust", "sentabr", "oktabr", "noyabr", "dekabr"];
const periodLabel = (period: string) => {
  const [year, month] = period.split("-");
  const name = MONTHS[Number(month) - 1];
  return `${name.charAt(0).toUpperCase()}${name.slice(1)} ${year}`;
};
const shiftPeriod = (period: string, delta: number) => {
  const [year, month] = period.split("-").map(Number);
  const date = new Date(year, month - 1 + delta, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
};
const nowPeriod = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
};

const STATUS: Record<RetentionStatus, { label: string; className: string }> = {
  retained: { label: "Saqlanib qolgan", className: "bg-green-50 text-green-700" },
  unpaid: { label: "To‘lamagan", className: "bg-amber-50 text-amber-700" },
  left: { label: "Ketgan", className: "bg-red-50 text-red-700" },
};

function Stat({ label, value, tone }: { label: string; value: string | number; tone?: string }) {
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-4">
      <div className="text-xs font-medium text-gray-500">{label}</div>
      <div className={`mt-1 text-2xl font-bold ${tone ?? "text-gray-900"}`}>{value}</div>
    </div>
  );
}

function Meter({ percent, threshold }: { percent: number | null; threshold: number }) {
  const value = percent ?? 0;
  return (
    <div className="relative mt-3 h-3 rounded-full bg-gray-100" role="img" aria-label={`Saqlab qolish ${value}%`}>
      <div className={`h-full rounded-full ${value >= threshold ? "bg-green-500" : "bg-amber-500"}`} style={{ width: `${Math.min(100, value)}%` }} />
      <div className="absolute -top-1 h-5 w-0.5 bg-gray-900" style={{ left: `${threshold}%` }} title={`${threshold}% chegara`} />
    </div>
  );
}

function Banner({ result }: { result: RetentionResult }) {
  if (result.total === 0) return <p className="rounded-xl bg-gray-50 px-4 py-3 text-sm text-gray-600">Bu oyda hisoblanadigan o‘quvchi yöq.</p>;
  if (result.passed) {
    return (
      <p className="rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">
        {result.provisional ? "Hozircha " : ""}Natija {result.threshold}% dan yuqori — superadmin saqlab qolish KPI’sini belgilaydi.
        {result.awardAmount ? ` Belgilangan KPI: ${money(result.awardAmount)}.` : ""}
      </p>
    );
  }
  return (
    <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
      {result.cancelled
        ? `Natija ${result.threshold}% dan kam — bu oyda yig‘ilgan KPI’lar bekor qilindi.`
        : `Hozircha natija ${result.threshold}% dan kam. Oy tugaganda shunday qolsa, bu oyda yig‘ilgan KPI’lar bekor bölidi.`}
    </p>
  );
}

function AwardForm({ result, onDone }: { result: RetentionResult; onDone: () => void }) {
  const [amount, setAmount] = useState(result.awardAmount ?? 0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const save = async () => {
    setBusy(true);
    setError("");
    try {
      await awardRetention({ userId: result.managerId, period: result.period, amount });
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Saqlanmadi.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="flex items-center justify-end gap-2" onClick={(event) => event.stopPropagation()}>
      <div className="w-36"><MoneyInput value={amount} min={0} onChange={(event) => setAmount(Number(event.target.value) || 0)} className={inputClass} /></div>
      <button type="button" disabled={busy} onClick={save} className={`${primaryButton} !min-h-10 !px-3`}>{busy ? "…" : "Belgilash"}</button>
      {error && <span className="text-xs text-red-600">{error}</span>}
    </div>
  );
}

export default function RetentionPage() {
  const role = getAdminUser()?.role;
  const supervisor = role !== "manager";
  const canAward = role === "superadmin";
  const [period, setPeriod] = useState(nowPeriod());
  const [managerId, setManagerId] = useState<number | undefined>();
  const [data, setData] = useState<RetentionView | null>(null);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<RetentionStatus | "all">("all");

  const load = useCallback(() => {
    getRetention(period, managerId).then((next) => { setData(next); setError(""); }).catch((err) => setError(err instanceof Error ? err.message : "Yuklanmadi."));
  }, [period, managerId]);
  useEffect(() => { setData(null); load(); }, [load]);

  const selected = data?.managers.find((item) => item.managerId === managerId) ?? (supervisor ? undefined : data?.managers[0]);
  const students = useMemo(() => (data?.students ?? []).filter((item) => filter === "all" || item.status === filter), [data, filter]);
  const atEnd = period >= nowPeriod();
  const cfg = data?.config ?? { threshold: data?.threshold ?? 80, ratePct: 0.5, settleDay: 10 };

  return (
    <div className="space-y-4">
      <PageHeader
        icon={<UserCheck size={22} />}
        title="Saqlab qolish"
        description={`Oy boşida guruhdagi o‘quvçilardan nechtasi o‘quv markazda qolgani va to‘lovni o‘z vaqtida qilgani. ${cfg.threshold}% va undan yuqori bölsa, keyingi oyning ${cfg.settleDay}-sanasida menejerga şu oyda guruhlariga tüşgan tölovlarning ${cfg.ratePct}% i KPI bölib yoziladi (Yoshulli summani özgartira oladi); kam bölsa, oydagi KPI’lar bekor böladi.`}
        actions={
          <div className="inline-flex items-center rounded-lg border border-gray-200 bg-white">
            <button type="button" onClick={() => setPeriod(shiftPeriod(period, -1))} className="grid h-10 w-9 place-items-center text-gray-600 hover:bg-gray-50" aria-label="Oldingi oy"><ChevronLeft size={16} /></button>
            <span className="min-w-36 px-2 text-center text-sm font-semibold text-gray-900">{periodLabel(period)}</span>
            <button type="button" disabled={atEnd} onClick={() => setPeriod(shiftPeriod(period, 1))} className="grid h-10 w-9 place-items-center text-gray-600 hover:bg-gray-50 disabled:opacity-30" aria-label="Keyingi oy"><ChevronRight size={16} /></button>
          </div>
        }
      />
      <ErrorNote message={error} />
      {canAward && data?.config && <ConfigCard key={JSON.stringify(data.config)} value={data.config} onSaved={load} />}
      {!data && !error && <p className="py-10 text-center text-sm text-gray-400">Yuklanmoqda…</p>}

      {data && period < data.firstPeriod && (
        <p className="rounded-xl bg-gray-50 px-4 py-3 text-sm text-gray-600">{periodLabel(data.firstPeriod)} dan oldingi oylarda KPI bekor qilinmaydi — natija faqat ma’lumot uçun.</p>
      )}

      {data && supervisor && (
        <section className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
          {data.managers.length === 0 ? (
            <EmptyState icon={<UserCheck size={28} />} title="Menejer yöq" text="Tanlangan filialda faol menejer topilmadi." />
          ) : (
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="border-b border-gray-200 bg-gray-50 text-xs uppercase text-gray-500">
                <tr><th className="px-4 py-3">Menejer</th><th className="px-4 py-3 text-right">Jami</th><th className="px-4 py-3 text-right">Ketgan</th><th className="px-4 py-3 text-right">To‘lamagan</th><th className="px-4 py-3 text-right">Saqlangan</th><th className="px-4 py-3 text-right">Foiz</th>{canAward && <th className="px-4 py-3 text-right">KPI</th>}</tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {data.managers.map((item) => (
                  <tr key={item.managerId} onClick={() => setManagerId(item.managerId === managerId ? undefined : item.managerId)} className={`cursor-pointer hover:bg-gray-50 ${item.managerId === managerId ? "bg-gray-50" : ""}`}>
                    <td className="px-4 py-3 font-semibold text-gray-900">{item.managerName}</td>
                    <td className="px-4 py-3 text-right">{item.total}</td>
                    <td className="px-4 py-3 text-right text-red-600">{item.left}</td>
                    <td className="px-4 py-3 text-right text-amber-600">{item.unpaid}</td>
                    <td className="px-4 py-3 text-right text-green-700">{item.retained}</td>
                    <td className={`px-4 py-3 text-right font-bold ${item.total === 0 ? "text-gray-400" : item.passed ? "text-green-700" : "text-red-600"}`}>{item.percent === null ? "—" : `${item.percent}%`}</td>
                    {canAward && (
                      <td className="px-4 py-2 text-right">
                        {item.passed && item.total > 0 ? <AwardForm key={`${item.managerId}-${item.period}-${item.awardAmount}`} result={item} onDone={load} />
                          : <span className="text-xs text-gray-400">{item.cancelled ? "Bekor" : "—"}</span>}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      )}

      {data && selected && (
        <section className="space-y-3">
          {supervisor && <h2 className="text-base font-bold text-gray-900">{selected.managerName}</h2>}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            <Stat label="Jami o‘quvçilar" value={selected.total} />
            <Stat label="Ketgan" value={selected.left} tone="text-red-600" />
            <Stat label="To‘lamagan" value={selected.unpaid} tone="text-amber-600" />
            <Stat label="Saqlanib qolgan" value={selected.retained} tone="text-green-700" />
            <Stat label="Saqlab qolish" value={selected.percent === null ? "—" : `${selected.percent}%`} tone={selected.total === 0 ? undefined : selected.passed ? "text-green-700" : "text-red-600"} />
          </div>
          <Meter percent={selected.percent} threshold={selected.threshold} />
          <Banner result={selected} />
          <p className="text-xs text-gray-500">Saqlanib qolgan: guruhda qolgan va kamida 2 oylik kurs pulini hamda oy oxirigacha bölishi kerak bölgan oylik to‘lovni to‘lagan öquvçi. Boşqa guruhga ötkazilganlar hisobga olinmaydi.</p>

          <div className="flex flex-wrap gap-1">
            {(["all", "retained", "unpaid", "left"] as const).map((key) => (
              <button key={key} type="button" onClick={() => setFilter(key)} className={`min-h-9 rounded-lg px-3 text-sm font-semibold ${filter === key ? "bg-gray-900 text-white" : "border border-gray-200 bg-white text-gray-600 hover:bg-gray-50"}`}>
                {key === "all" ? "Hammasi" : STATUS[key].label}
              </button>
            ))}
          </div>
          <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
            {students.length === 0 ? (
              <EmptyState icon={<UserCheck size={28} />} title="Öquvçi yöq" text="Tanlangan holat bo‘yicha öquvçi topilmadi." />
            ) : (
              <table className="w-full min-w-[560px] text-left text-sm">
                <thead className="border-b border-gray-200 bg-gray-50 text-xs uppercase text-gray-500">
                  <tr><th className="px-4 py-3">Öquvçi</th><th className="px-4 py-3">Guruh</th><th className="px-4 py-3 text-right">Kerak</th><th className="px-4 py-3 text-right">To‘langan</th><th className="px-4 py-3">Holat</th></tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {students.map((item) => (
                    <tr key={item.studentId}>
                      <td className="px-4 py-3 font-semibold text-gray-900">{item.fullName}</td>
                      <td className="px-4 py-3 text-gray-600">{item.groups || "—"}</td>
                      <td className="px-4 py-3 text-right">{money(item.required)}</td>
                      <td className="px-4 py-3 text-right">{money(item.paid)}</td>
                      <td className="px-4 py-3"><Badge className={STATUS[item.status].className}>{STATUS[item.status].label}</Badge></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>
      )}
      {data && supervisor && !selected && data.managers.length > 0 && <p className="text-sm text-gray-500">Öquvçilar ro‘yxatini ko‘rish uçun menejerni tanlang.</p>}
    </div>
  );
}

/** Yoshulli: saqlab qolish chegarasi, bonus foizi va oy natijasi yopiladigan sana. */
function ConfigCard({ value, onSaved }: { value: RetentionConfig; onSaved: () => void }) {
  const [form, setForm] = useState({ threshold: String(value.threshold), ratePct: String(value.ratePct), settleDay: String(value.settleDay) });
  const [msg, setMsg] = useState("");
  const [saving, setSaving] = useState(false);
  const changed = form.threshold !== String(value.threshold) || form.ratePct !== String(value.ratePct) || form.settleDay !== String(value.settleDay);
  async function save(event: FormEvent) {
    event.preventDefault();
    setSaving(true); setMsg("");
    try {
      await saveRetentionConfig({ threshold: Number(form.threshold.replace(",", ".")), ratePct: Number(form.ratePct.replace(",", ".")), settleDay: Number(form.settleDay) });
      setMsg("Saqlandi."); onSaved();
    } catch (err) { setMsg(err instanceof Error ? err.message : "Saqlanmadi."); } finally { setSaving(false); }
  }
  const field = (key: keyof typeof form, label: string, hint: string) => (
    <label className="text-xs font-semibold text-gray-500">{label}
      <input inputMode="decimal" value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value.replace(/[^\d.,]/g, "") })} className={`${inputClass} mt-1`} />
      <span className="mt-1 block font-normal text-gray-400">{hint}</span>
    </label>
  );
  return (
    <form onSubmit={save} className="rounded-xl border border-gray-200 bg-white p-4">
      <div className="text-sm font-semibold text-gray-900">Bonus qoidasi</div>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        {field("threshold", "Saqlab qolish kamida, %", "Masalan 80 yoki 90")}
        {field("ratePct", "Bonus: tölovlarning, %", "Masalan 0,5")}
        {field("settleDay", "Keyingi oyning qaysi sanasida", "1 dan 28 gaça")}
      </div>
      <div className="mt-3 flex items-center gap-3">
        <button type="submit" disabled={saving || !changed} className={primaryButton}>Saqlaş</button>
        {msg && <span className="text-sm text-gray-600">{msg}</span>}
      </div>
    </form>
  );
}
