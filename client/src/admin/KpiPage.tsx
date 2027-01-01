import { Fragment, useEffect, useMemo, useState, type FormEvent } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, ChevronsUpDown, Download, Gauge, MinusCircle, Search, X } from "lucide-react";
import { getKpi, getKpiHistory, getKpiRules, penalizeKpi, removeKpiPenalty, updateKpiRule, type KpiEmployee, type KpiHistoryItem, type KpiLevel, type KpiOverview, type KpiRule } from "../services/kpiApi";
import { ErrorNote } from "./studentUi";
import { Dialog, downloadCsv, EmptyState, inputClass, money, PageHeader, primaryButton, secondaryButton } from "./ui";
import MoneyInput from "../components/MoneyInput";
import { hasText } from "../lib/alphabetFold";

const ROLE_LABELS: Record<string, string> = {
  hr: "HR", head_manager: "Bosh menejer", manager: "Menejer", examiner: "Imtihonçi", teacher: "Öqituvçi", author: "Savol tuzuvçi", warehouse: "Ombor mudiri",
  branch: "Filial", yurist: "Yurist", accountant: "Moliyaçi", chief_accountant: "Bosh moliyaçi", support_teacher: "Support öqituvçi", sales: "Sotuv", project_manager: "Loyihalar", staff: "Hamma xodim",
};
const ROLE_PLURAL: Record<string, string> = {
  hr: "HR", head_manager: "Bosh menejerlar", manager: "Menejerlar", examiner: "Imtihonçilar", teacher: "Öqituvçilar", author: "Savol tuzuvçilar", warehouse: "Ombor mudirlari",
  branch: "Filiallar", yurist: "Yuristlar", accountant: "Moliyaçilar", chief_accountant: "Bosh moliyaçi", support_teacher: "Support öqituvçilar", sales: "Sotuv menejerlari", project_manager: "Loyihalar menejerlari", staff: "Hamma xodimlar (davomat)",
};

const MONTHS = ["yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avgust", "sentabr", "oktabr", "noyabr", "dekabr"];
const periodLabel = (period: string) => {
  const [year, month] = period.split("-");
  return `${MONTHS[Number(month) - 1]} ${year}`;
};
const currentPeriod = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
};
const signed = (value: number) => (value === 0 ? "—" : `${value > 0 ? "+" : ""}${money(value)}`);

const shiftPeriod = (period: string, delta: number) => {
  const [year, month] = period.split("-").map(Number);
  const date = new Date(year, month - 1 + delta, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
};
const cap = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** KPI manbalari: rang bilan ajratiladi (jadvaldagi chiziqda va chiplarda bir xil). */
const SOURCES = [
  { key: "resultsAmount", label: "Natijalar", bar: "bg-sky-500" },
  { key: "eventsAmount", label: "Tadbirlar", bar: "bg-violet-500" },
  { key: "attendanceAmount", label: "Davomat", bar: "bg-amber-500" },
  { key: "ledgerAmount", label: "Anketa, varaq", bar: "bg-emerald-500" },
  { key: "tasksAmount", label: "Vazifalar", bar: "bg-teal-500" },
] as const;

type Tab = "rules" | "report" | "history";
const TABS: { id: Tab; label: string; hint: string }[] = [
  { id: "rules", label: "KPI summalari", hint: "Qaysi iş uçun qança KPI berilişi" },
  { id: "report", label: "Oy hisobi", hint: "Xodimlar oyligi va KPI’si" },
  { id: "history", label: "KPI tarixi", hint: "Kimga, nima uçun, qaçon KPI berilgan" },
];

/** Oy tanlash: oldingi/keyingi oyga o'tish tugmalari bilan. */
function MonthNav({ period, onChange }: { period: string; onChange: (period: string) => void }) {
  const atEnd = period >= currentPeriod();
  return (
    <div className="inline-flex items-center rounded-lg border border-gray-200 bg-white">
      <button type="button" onClick={() => onChange(shiftPeriod(period, -1))} className="grid h-10 w-9 place-items-center text-gray-600 hover:bg-gray-50" aria-label="Oldingi oy"><ChevronLeft size={16} /></button>
      <span className="min-w-36 px-2 text-center text-sm font-semibold text-gray-900">{cap(periodLabel(period))}</span>
      <button type="button" disabled={atEnd} onClick={() => onChange(shiftPeriod(period, 1))} className="grid h-10 w-9 place-items-center text-gray-600 hover:bg-gray-50 disabled:opacity-30" aria-label="Keyingi oy"><ChevronRight size={16} /></button>
    </div>
  );
}

export default function KpiPage() {
  const [tab, setTab] = useState<Tab>("rules");
  const [rules, setRules] = useState<KpiRule[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    getKpiRules().then(setRules).catch((err) => setError(err instanceof Error ? err.message : "Qoidalar yuklanmadi."));
  }, []);

  return (
    <div className="space-y-4">
      <PageHeader
        icon={<Gauge size={22} />}
        title="KPI"
        description="Qaysi iş uçun qança KPI berilişini şu yerda belgilaysiz. Oddiy KPI iş bajarilganda yoziladi, moliyaçi plan KPI’si esa plan foiziga qarab hisoblanadi."
      />
      {error && <ErrorNote message={error} />}

      <div role="tablist" className="flex flex-wrap gap-1 rounded-xl border border-gray-200 bg-white p-1">
        {TABS.map((item) => (
          <button key={item.id} type="button" role="tab" aria-selected={tab === item.id} onClick={() => setTab(item.id)} title={item.hint}
            className={`min-h-10 flex-1 rounded-lg px-3 text-sm font-semibold transition sm:flex-none sm:px-5 ${tab === item.id ? "bg-gray-900 text-white" : "text-gray-600 hover:bg-gray-100"}`}>
            {item.label}
          </button>
        ))}
      </div>

      {tab === "rules" ? <RulesTab rules={rules} /> : tab === "report" ? <ReportTab /> : <HistoryTab />}
    </div>
  );
}

/* ───────────────────────── Nimaga KPI beriladi ───────────────────────── */

const CLOSED_KEY = "kpi-rules-closed";
const readClosed = (): string[] => {
  try { const raw = JSON.parse(localStorage.getItem(CLOSED_KEY) ?? "[]"); return Array.isArray(raw) ? raw.filter((item): item is string => typeof item === "string") : []; } catch { return []; }
};

function RulesTab({ rules }: { rules: KpiRule[] | null }) {
  const [closed, setClosed] = useState<string[]>(readClosed);
  const groups = useMemo(() => {
    const map = new Map<string, KpiRule[]>();
    (rules ?? []).forEach((rule) => map.set(rule.role, [...(map.get(rule.role) ?? []), rule]));
    return [...map.entries()];
  }, [rules]);

  const update = (next: string[]) => {
    setClosed(next);
    try { localStorage.setItem(CLOSED_KEY, JSON.stringify(next)); } catch { /* saqlanmasa ham ishlayveradi */ }
  };
  const toggle = (role: string) => update(closed.includes(role) ? closed.filter((item) => item !== role) : [...closed, role]);

  if (rules === null) return <p className="text-sm text-gray-500">Yuklanmoqda…</p>;
  const allClosed = groups.length > 0 && groups.every(([role]) => closed.includes(role));
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-start gap-3">
        <p className="min-w-0 flex-1 basis-80 text-sm text-gray-600">Har bir iş uçun KPI summasini yozing: summa maydondan çiqqaç özi saqlanadi. Summa butun rolga amal qiladi (masalan, barça öqituvçilarga). 0 yoki “öçiq” bölsa, KPI yozilmaydi; yangi summa faqat keyingi işlarga ta’sir qiladi.</p>
        <button type="button" className={secondaryButton} onClick={() => update(allClosed ? [] : groups.map(([role]) => role))}>
          <ChevronsUpDown size={14} /> {allClosed ? "Hammasini oçiş" : "Hammasini yiğiş"}
        </button>
      </div>
      {groups.map(([role, items]) => {
        const open = !closed.includes(role);
        const activeCount = items.filter((rule) => rule.active && (rule.amount > 0 || rule.levels.length > 0)).length;
        return (
          <section key={role} className="overflow-hidden rounded-xl border border-gray-200 bg-white">
            <button type="button" onClick={() => toggle(role)} aria-expanded={open} className="flex w-full items-center gap-3 bg-gray-50 px-5 py-3 text-left transition hover:bg-gray-100">
              <ChevronDown size={16} className={`shrink-0 text-gray-500 transition-transform duration-200 ${open ? "" : "-rotate-90"}`} />
              <h3 className="text-sm font-bold text-gray-900">{ROLE_PLURAL[role] ?? role}</h3>
              <span className="ml-auto flex items-center gap-2 text-xs text-gray-500">
                {items.length} ta iş
                <span className={`rounded-full px-2 py-0.5 font-semibold ${activeCount > 0 ? "bg-green-100 text-green-700" : "bg-gray-200 text-gray-600"}`}>{activeCount} ta beriladi</span>
              </span>
            </button>
            <div className="grid transition-[grid-template-rows] duration-200 ease-out" style={{ gridTemplateRows: open ? "1fr" : "0fr" }}>
              <div className="min-h-0 overflow-hidden" inert={!open}>
                <table className="w-full table-fixed border-t border-gray-200 text-left text-sm">
                  <colgroup><col /><col style={{ width: 220 }} /><col style={{ width: 160 }} /></colgroup>
                  <thead className="text-xs uppercase tracking-wide text-gray-400">
                    <tr><th className="px-5 pb-1 pt-3 font-semibold">Qaysi iş uçun</th><th className="px-3 pb-1 pt-3 text-right font-semibold">KPI summasi</th><th className="px-5 pb-1 pt-3 font-semibold">Holat</th></tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {items.map((rule) => (rule.kind === "plan" ? <PlanRuleRows key={rule.key} rule={rule} /> : <RuleRows key={rule.key} rule={rule} />))}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        );
      })}
      <p className="text-xs text-gray-500">Tadbirdagi rollar uçun KPI summasi tadbirning özida (“Tadbirlar” bölimi) belgilanadi.</p>
    </div>
  );
}

/** Natija qoidalari uchun daraja jadvali tahrirlagichi. */
function LevelsEditor({ levels, onChange, percent = false }: { levels: KpiLevel[]; onChange: (levels: KpiLevel[]) => void; percent?: boolean }) {
  const set = (index: number, patch: Partial<KpiLevel>) => onChange(levels.map((level, i) => (i === index ? { ...level, ...patch } : level)));
  return (
    <div className="space-y-1.5">
      {levels.map((level, index) => (
        <div key={index} className="flex items-center gap-2">
          <input value={level.label} maxLength={20} onChange={(event) => set(index, { label: event.target.value })} className={inputClass} style={{ width: 96 }} placeholder={percent ? "95 %" : "B2"} aria-label={percent ? "Davomat foizi" : "Daraja nomi"} />
          <MoneyInput min={0} value={String(level.amount)} onChange={(event) => set(index, { amount: Number(event.target.value) || 0 })} className={`${inputClass} text-right`} style={{ width: 132 }} aria-label={`${level.label || "Daraja"}: summa`} />
          <button type="button" onClick={() => onChange(levels.filter((_, i) => i !== index))} className="rounded-lg p-2 text-gray-400 hover:bg-red-50 hover:text-red-600" aria-label="Darajani olib taşlaş"><X size={14} /></button>
        </div>
      ))}
      <button type="button" onClick={() => onChange([...levels, { label: "", amount: 0 }])} className="text-sm font-semibold text-gray-700 hover:underline">+ Daraja qöşiş</button>
    </div>
  );
}

/** Moliyachi plan KPI'si: belgilangan summa (so'm yoki dollar), oy tugagach qolgan to'lovni hisoblash muddati. */
function PlanRuleRows({ rule }: { rule: KpiRule }) {
  const [saved, setSaved] = useState({ amount: rule.amount, active: rule.active, currency: rule.currency, usdRate: rule.usdRate, graceDays: rule.graceDays, minPercent: rule.minPercent ?? 0 });
  const [amount, setAmount] = useState(String(rule.amount));
  const [currency, setCurrency] = useState<"UZS" | "USD">(rule.currency);
  const [usdRate, setUsdRate] = useState(String(rule.usdRate || ""));
  const [graceDays, setGraceDays] = useState(String(rule.graceDays));
  const [minPercent, setMinPercent] = useState(String(rule.minPercent ?? 0));
  const [status, setStatus] = useState<"idle" | "saving" | "saved">("idle");
  const [error, setError] = useState("");

  const next = { amount: Number(amount) || 0, active: saved.active, currency, usdRate: currency === "USD" ? Number(usdRate) || 0 : saved.usdRate, graceDays: Math.min(31, Math.max(0, Math.floor(Number(graceDays) || 0))), minPercent: Math.min(100, Math.max(0, Math.floor(Number(minPercent) || 0))) };
  const dirty = next.amount !== saved.amount || next.currency !== saved.currency || next.usdRate !== saved.usdRate || next.graceDays !== saved.graceDays || next.minPercent !== saved.minPercent;

  const persist = async (body: typeof next) => {
    if (body.currency === "USD" && body.amount > 0 && body.active && body.usdRate <= 0) return setError("Dollar kursini (söm) yozing.");
    setStatus("saving");
    setError("");
    try {
      await updateKpiRule(rule.key, body);
      setSaved(body);
      setStatus("saved");
      window.setTimeout(() => setStatus((current) => (current === "saved" ? "idle" : current)), 2200);
    } catch (err) {
      setStatus("idle");
      setError(err instanceof Error ? err.message : "Saqlanmadi.");
    }
  };
  const toggle = (checked: boolean) => void persist({ ...saved, active: checked });
  const shown = saved.currency === "USD" ? `${saved.amount} $` : `${saved.amount.toLocaleString("ru-RU")} söm`;

  return (
    <>
      <tr className={saved.active ? "" : "bg-gray-50/40"}>
        <td className={`px-5 py-4 ${saved.active ? "" : "opacity-60"}`}>
          <div className="font-semibold text-gray-900">{rule.label}</div>
          {rule.hint && <div className="text-xs text-gray-500">{rule.hint}</div>}
          {error && <div className="mt-1 text-xs font-semibold text-red-600">{error}</div>}
        </td>
        <td className="px-3 py-4 text-right text-sm font-semibold text-gray-900">{shown} <span className="font-normal text-gray-500">/ oy</span></td>
        <td className="px-5 py-4">
          <label className="inline-flex cursor-pointer items-center gap-2.5" title={saved.active ? "KPI beriladi" : "KPI berilmaydi"}>
            <input type="checkbox" checked={saved.active} onChange={(event) => toggle(event.target.checked)} className="peer sr-only" aria-label={`${rule.label}: faol`} />
            <span className="relative h-5 w-9 rounded-full bg-gray-300 transition peer-checked:bg-green-600 peer-focus-visible:ring-2 peer-focus-visible:ring-green-600/40 after:absolute after:left-0.5 after:top-0.5 after:h-4 after:w-4 after:rounded-full after:bg-white after:transition peer-checked:after:translate-x-4" />
            <span className="text-xs font-semibold text-gray-600">{saved.active ? "Beriladi" : "Öçiq"}</span>
          </label>
        </td>
      </tr>
      <tr className="bg-gray-50/60">
        <td colSpan={3} className="px-5 py-4">
          <div className="flex flex-wrap items-end gap-3">
            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-gray-600">Belgilangan summa (oyiga)</span>
              <MoneyInput min={0} value={amount} onChange={(event) => setAmount(event.target.value)} className={`${inputClass} text-right`} style={{ width: 150 }} aria-label="Belgilangan KPI summasi" />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-gray-600">Valyuta</span>
              <select value={currency} onChange={(event) => setCurrency(event.target.value as "UZS" | "USD")} className={inputClass} style={{ width: 110 }} aria-label="Valyuta">
                <option value="UZS">Söm</option>
                <option value="USD">Dollar ($)</option>
              </select>
            </label>
            {currency === "USD" && (
              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-gray-600">1 $ necha söm</span>
                <MoneyInput min={0} value={usdRate} onChange={(event) => setUsdRate(event.target.value)} className={`${inputClass} text-right`} style={{ width: 120 }} aria-label="Dollar kursi" />
              </label>
            )}
            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-gray-600">Oy tugagach qolganini olish (kun)</span>
              <input type="number" min={0} max={31} value={graceDays} onChange={(event) => setGraceDays(event.target.value)} className={`${inputClass} text-right`} style={{ width: 120 }} aria-label="Muddat (kun)" />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-gray-600">KPI boshlanish chegarasi (%)</span>
              <input type="number" min={0} max={100} value={minPercent} onChange={(event) => setMinPercent(event.target.value)} className={`${inputClass} text-right`} style={{ width: 120 }} aria-label="Minimal foiz" />
            </label>
            <button type="button" disabled={!dirty || status === "saving"} onClick={() => void persist(next)} className={`${primaryButton} disabled:opacity-40`}>{status === "saving" ? "Saqlanmoqda…" : status === "saved" ? "Saqlandi ✓" : "Saqlaş"}</button>
          </div>
          {(() => {
            const total = next.currency === "USD" ? next.amount * next.usdRate : next.amount;
            const lowRate = next.currency === "USD" && next.usdRate > 0 && next.usdRate < 1000;
            return (
              <p className={`mt-2 text-xs font-semibold ${lowRate ? "text-amber-700" : "text-gray-700"}`}>
                {next.amount > 0 ? `Oyiga jami: ${total.toLocaleString("ru-RU")} söm` : "Summa yozilmagan"}
                {lowRate ? " · dollar kursi juda kam, 1 $ odatda 12 000 sömdan yuqori" : ""}
              </p>
            );
          })()}
          <p className="mt-2 text-xs text-gray-500">
            {rule.key === "chief_accountant_plan" ? "Hamma moliyaçilar rejasi foizining örtaçasi olinadi (masalan 90 % va 75 % → 82,5 %): belgilangan summaning şunça foizi beriladi." : "Moliyaçi o‘z guruhlaridagi oylik rejaning necha foizini yig‘sa, belgilangan summaning shuncha foizini oladi (50 % = yarmi, 0 % = 0)."}{saved.minPercent > 0 ? ` Reja kamida ${saved.minPercent} % yig‘ilmasa KPI berilmaydi, ${saved.minPercent} % dan boshlab yuqoridagi hisob ishlaydi.` : " Chegara 0 bölsa, istalgan foizga KPI beriladi."} Oy tugagach {saved.graceDays} kun ichida qolgan to‘lov yig‘ilsa, qolgan qismi ham hisoblanadi. Natija “Oy hisobi”da har soatda yangilanadi.
          </p>
        </td>
      </tr>
    </>
  );
}

type Saved = { amount: number; active: boolean; levels: KpiLevel[] };

function RuleRows({ rule }: { rule: KpiRule }) {
  const percentLevels = rule.key === "staff_attendance";
  const supportsLevels = rule.key.startsWith("result_") || percentLevels;
  const [saved, setSaved] = useState<Saved>({ amount: rule.amount, active: rule.active, levels: rule.levels });
  const [amount, setAmount] = useState(String(rule.amount));
  const [active, setActive] = useState(rule.active);
  const [levels, setLevels] = useState<KpiLevel[]>(rule.levels);
  const [showLevels, setShowLevels] = useState(false);
  const [status, setStatus] = useState<"idle" | "saving" | "saved">("idle");
  const [error, setError] = useState("");
  const scalable = rule.key === "deal_agreed";
  const [discountScaled, setDiscountScaled] = useState(rule.discountScaled);
  const hasThreshold = rule.key === "hr_staff_attendance";
  const [threshold, setThreshold] = useState(String(rule.minPercent ?? 0));
  const saveThreshold = async () => {
    const value = Math.min(100, Math.max(0, Math.round(Number(threshold) || 0)));
    setThreshold(String(value)); setError("");
    try { await updateKpiRule(rule.key, { amount: saved.amount, active, minPercent: value }); } catch (err) { setError(err instanceof Error ? err.message : "Saqlanmadi."); }
  };

  const saveScaled = async (value: boolean) => {
    setDiscountScaled(value);
    setError("");
    try {
      await updateKpiRule(rule.key, { amount: saved.amount, active, discountScaled: value });
    } catch (err) {
      setDiscountScaled(!value);
      setError(err instanceof Error ? err.message : "Saqlanmadi.");
    }
  };

  const persist = async (next: Saved) => {
    if (next.levels.some((level) => !level.label.trim())) return setError("Daraja nomini yozing yoki qatorni olib taşlang.");
    setStatus("saving");
    setError("");
    try {
      await updateKpiRule(rule.key, { amount: next.amount, active: next.active, ...(supportsLevels ? { levels: next.levels.map((level) => ({ label: level.label.trim(), amount: level.amount })) } : {}) });
      setSaved(next);
      setStatus("saved");
      window.setTimeout(() => setStatus((current) => (current === "saved" ? "idle" : current)), 2200);
    } catch (err) {
      setStatus("idle");
      setError(err instanceof Error ? err.message : "Saqlanmadi.");
    }
  };

  const commitAmount = () => {
    const value = Number(amount) || 0;
    if (value !== saved.amount) void persist({ amount: value, active, levels });
  };
  const toggle = (next: boolean) => {
    setActive(next);
    void persist({ amount: saved.amount, active: next, levels: saved.levels });
  };
  const levelsDirty = JSON.stringify(levels) !== JSON.stringify(saved.levels);
  const byLevel = supportsLevels && (levels.length > 0 || showLevels);

  return (
    <>
      <tr className={active ? "" : "bg-gray-50/40"}>
        <td className={`px-5 py-4 ${active ? "" : "opacity-60"}`}>
          <div className="font-semibold text-gray-900">{rule.label}</div>
          {rule.hint && <div className="text-xs text-gray-500">{rule.hint}</div>}
          {hasThreshold && (
            <label className="mt-2 flex items-center gap-2 text-xs text-gray-600">
              Davomat kamida
              <input type="number" min={0} max={100} value={threshold} onChange={(event) => setThreshold(event.target.value)} onBlur={() => void saveThreshold()}
                className={`${inputClass} text-right`} style={{ width: 80 }} aria-label={`${rule.label}: chegara foizi`} />
              %
            </label>
          )}
          {supportsLevels && !byLevel && <button type="button" onClick={() => { setShowLevels(true); setLevels([{ label: "", amount: 0 }]); }} className="mt-1 text-xs font-semibold text-gray-600 hover:underline">{percentLevels ? "Foiz pog‘onalarini qöşiş" : "Daraja böyiça belgilaş"}</button>}
          {scalable && (
            <label className="mt-2 flex cursor-pointer items-start gap-2 text-xs text-gray-600">
              <input type="checkbox" checked={discountScaled} onChange={(event) => void saveScaled(event.target.checked)} className="mt-0.5 h-3.5 w-3.5 accent-green-600" />
              <span>Chegirmaga qarab kamaytirish: chegirma qançalik katta bölsa, KPI şunçalik kam beriladi{discountScaled && (Number(amount) || 0) > 0 ? ` (masalan 25 % çegirmada ${Math.round((Number(amount) || 0) * 0.75).toLocaleString("ru-RU")} söm, çegirmasiz ${(Number(amount) || 0).toLocaleString("ru-RU")} söm)` : ""}</span>
            </label>
          )}
          {error && <div className="mt-1 text-xs font-semibold text-red-600">{error}</div>}
        </td>
        <td className="px-3 py-4 text-right">
          {byLevel ? (
            <button type="button" onClick={() => setShowLevels((value) => !value)} aria-expanded={showLevels} className="inline-flex items-center gap-1 text-sm font-semibold text-gray-800 hover:underline">
              {percentLevels ? "Foiz böyiça" : "Daraja böyiça"} · {levels.length} ta <ChevronDown size={14} className={`transition ${showLevels ? "rotate-180" : ""}`} />
            </button>
          ) : (
            <MoneyInput min={0} value={amount} onChange={(event) => setAmount(event.target.value)} onBlur={commitAmount} onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }} className={`${inputClass} text-right`} style={{ width: 160 }} aria-label={`${rule.label}: summa`} />
          )}
        </td>
        <td className="px-5 py-4">
          <div className="flex items-center gap-2.5">
            <label className="inline-flex cursor-pointer items-center" title={active ? "KPI beriladi" : "KPI berilmaydi"}>
              <input type="checkbox" checked={active} onChange={(event) => toggle(event.target.checked)} className="peer sr-only" aria-label={`${rule.label}: faol`} />
              <span className="relative h-5 w-9 rounded-full bg-gray-300 transition peer-checked:bg-green-600 peer-focus-visible:ring-2 peer-focus-visible:ring-green-600/40 after:absolute after:left-0.5 after:top-0.5 after:h-4 after:w-4 after:rounded-full after:bg-white after:shadow after:transition peer-checked:after:translate-x-4" />
            </label>
            <span className={`text-xs font-semibold ${status === "saved" ? "text-green-700" : status === "saving" ? "text-gray-400" : active ? "text-gray-600" : "text-gray-400"}`}>
              {status === "saved" ? "Saqlandi ✓" : status === "saving" ? "Saqlanmoqda…" : active ? "Beriladi" : "Öçiq"}
            </span>
          </div>
        </td>
      </tr>
      {byLevel && showLevels && (
        <tr className="bg-gray-50/60">
          <td colSpan={3} className="px-5 py-4">
            <p className="mb-2 text-xs text-gray-500">{percentLevels ? "Oy davomati şu foizga yetsa summa oylikka qöşiladi. Eng yuqori yetgan pog‘ona olinadi: masalan 90 %, 95 %, 100 %." : "Öqituvçi natija yuklaganda şu röyxatdan darajani tanlaydi, KPI daraja summasidan olinadi."}</p>
            <LevelsEditor levels={levels} onChange={setLevels} percent={percentLevels} />
            <div className="mt-3 flex gap-2">
              <button type="button" disabled={!levelsDirty || status === "saving"} onClick={() => void persist({ amount: saved.amount, active, levels })} className={`${primaryButton} disabled:opacity-40`}>Darajalarni saqlaş</button>
              {levelsDirty && <button type="button" className={secondaryButton} onClick={() => { setLevels(saved.levels); setError(""); }}>Bekor</button>}
            </div>
          </td>
        </tr>
      )}
    </>
  );
}

/* ───────────────────────── Oy hisobi ───────────────────────── */

const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("");
type SortKey = "role" | "kpi" | "name";

function Tile({ label, value, hint, tone = "text-gray-900" }: { label: string; value: string; hint?: string; tone?: string }) {
  return (
    <div className="rounded-xl border border-gray-200 bg-white px-4 py-3">
      <div className="text-xs font-semibold uppercase tracking-wide text-gray-500">{label}</div>
      <div className={`mt-1 text-xl font-bold tabular-nums ${tone}`}>{value}</div>
      {hint && <div className="mt-0.5 text-xs text-gray-500">{hint}</div>}
    </div>
  );
}

/** Xodimning KPI'si manbalar bo'yicha rangli chiziq: qaysi ish ko'proq KPI keltirgani ko'rinadi. */
function SourceBar({ employee }: { employee: KpiEmployee }) {
  const parts = SOURCES.map((source) => ({ ...source, value: Math.max(0, employee[source.key]) })).filter((part) => part.value > 0);
  const total = parts.reduce((acc, part) => acc + part.value, 0);
  if (total === 0) return <div className="h-1.5 w-full rounded-full bg-gray-100" />;
  return (
    <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-gray-100" role="img" aria-label={parts.map((part) => `${part.label}: ${money(part.value)}`).join(", ")}>
      {parts.map((part) => <span key={part.key} className={part.bar} style={{ width: `${(part.value / total) * 100}%` }} title={`${part.label}: ${money(part.value)}`} />)}
    </div>
  );
}

function ReportTab() {
  const [period, setPeriod] = useState(currentPeriod());
  const [data, setData] = useState<KpiOverview | null>(null);
  const [error, setError] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<SortKey>("role");
  const [open, setOpen] = useState<number | null>(null);
  const [penalizeTarget, setPenalizeTarget] = useState<{ employee: KpiEmployee; initial?: { amount: number; reason: string } } | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let live = true;
    getKpi(period)
      .then((result) => { if (live) { setData(result); setError(""); } })
      .catch((err) => { if (live) setError(err instanceof Error ? err.message : "KPI yuklanmadi."); });
    return () => { live = false; };
  }, [period, version]);

  const all = useMemo(() => data?.employees ?? [], [data]);
  const employees = useMemo(() => {
    const text = query.trim().toLowerCase();
    const list = all.filter((item) => (!roleFilter || item.role === roleFilter) && (!text || hasText(item.fullName, text)));
    if (sort === "kpi") return [...list].sort((a, b) => b.kpiAmount - a.kpiAmount || a.fullName.localeCompare(b.fullName));
    if (sort === "name") return [...list].sort((a, b) => a.fullName.localeCompare(b.fullName));
    return list;
  }, [all, roleFilter, query, sort]);
  const totals = useMemo(() => ({
    kpi: all.reduce((acc, item) => acc + item.kpiAmount, 0),
    earned: all.filter((item) => item.kpiAmount > 0).length,
    top: all.reduce<KpiEmployee | null>((best, item) => (item.kpiAmount > (best?.kpiAmount ?? 0) ? item : best), null),
  }), [all]);

  const exportCsv = () => downloadCsv(
    `kpi-${period}.csv`,
    ["Xodim", "Rol", ...SOURCES.map((source) => source.label), "Olib qöyilgan", "KPI jami"],
    employees.map((item) => [item.fullName, ROLE_LABELS[item.role] ?? item.role, ...SOURCES.map((source) => item[source.key]), item.penaltyAmount, item.kpiAmount]),
  );

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <Tile label="KPI jami" value={money(totals.kpi)} tone={totals.kpi < 0 ? "text-red-600" : "text-green-700"} hint="Şu oy xodimlarga yozilgan" />
        <Tile label="KPI olganlar" value={`${totals.earned} / ${all.length}`} hint="xodim şu oy KPI olgan" />
        <Tile label="Eng köp KPI" value={totals.top ? money(totals.top.kpiAmount) : "—"} hint={totals.top ? totals.top.fullName : "Hali KPI yozilmagan"} />
      </div>
      <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-600" aria-label="KPI manbalari">
        {SOURCES.map((source) => <li key={source.key} className="flex items-center gap-1.5"><span className={`h-2 w-2 rounded-full ${source.bar}`} />{source.label}</li>)}
      </ul>

      <div className="flex flex-wrap items-center gap-2">
        <MonthNav period={period} onChange={setPeriod} />
        <div className="relative min-w-52 flex-1 basis-52">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input value={query} onChange={(event) => setQuery(event.target.value)} className={`${inputClass} pl-9`} placeholder="Xodim ismi böyiça qidiriş" aria-label="Qidiriş" />
        </div>
        <select value={roleFilter} onChange={(event) => setRoleFilter(event.target.value)} className={inputClass} style={{ width: 170 }} aria-label="Rol böyiça">
          <option value="">Barça rollar</option>
          {Object.keys(ROLE_LABELS).map((role) => <option key={role} value={role}>{ROLE_LABELS[role]}</option>)}
        </select>
        <select value={sort} onChange={(event) => setSort(event.target.value as SortKey)} className={inputClass} style={{ width: 230 }} aria-label="Saralaş">
          <option value="role">Saralaş: rol böyiça</option>
          <option value="kpi">Saralaş: KPI köpi avval</option>
          <option value="name">Saralaş: ism böyiça</option>
        </select>
        <button type="button" className={secondaryButton} onClick={exportCsv} disabled={employees.length === 0}><Download size={14} /> CSV</button>
      </div>
      {error && <ErrorNote message={error} />}

      {employees.length === 0 ? (
        <EmptyState icon={<Gauge size={22} />} title="Xodim topilmadi" text="Qidiruv yoki rol filtrini özgartiring." />
      ) : (
        <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
          <table className="w-full table-fixed text-left text-sm">
            <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
              <tr>
                <th className="px-5 py-2.5">Xodim</th>
                <th className="w-[45%] px-5 py-2.5 text-right">KPI</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {employees.map((employee) => {
                const expanded = open === employee.id;
                return (
                  <Fragment key={employee.id}>
                    <tr onClick={() => setOpen(expanded ? null : employee.id)} className="cursor-pointer hover:bg-gray-50">
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-3">
                          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gray-900/10 text-xs font-bold text-gray-700">{initials(employee.fullName)}</span>
                          <div className="min-w-0">
                            <div className="truncate font-semibold text-gray-900">{employee.fullName}</div>
                            <div className="text-xs text-gray-500">{ROLE_LABELS[employee.role] ?? employee.role}</div>
                          </div>
                          <ChevronDown size={14} className={`ml-auto shrink-0 text-gray-400 transition ${expanded ? "rotate-180" : ""}`} />
                        </div>
                      </td>
                      <td className="px-5 py-3">
                        <div className={`text-right font-semibold ${employee.kpiAmount < 0 ? "text-red-600" : employee.kpiAmount === 0 ? "text-gray-400" : "text-green-700"}`}>{signed(employee.kpiAmount)}</div>
                        {employee.cancelled && <div className="mt-0.5 text-right text-xs font-medium text-red-600" title={employee.cancelReason}>Bekor qilingan{employee.cancelledAmount ? ` (${money(employee.cancelledAmount)})` : ""}: saqlab qolish 90% dan kam</div>}
                        <div className="mt-1.5"><SourceBar employee={employee} /></div>
                      </td>
                    </tr>
                    {expanded && (
                      <tr className="bg-gray-50/70">
                        <td colSpan={2} className="px-5 py-4">
                          <EmployeeDetail employee={employee} period={period} version={version} onPenalize={(initial) => setPenalizeTarget({ employee, initial })} onChanged={() => setVersion((value) => value + 1)} />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="text-xs text-gray-500">Xodimni bossangiz, KPI qayerdan kelgani oçiladi.</p>

      {penalizeTarget && <PenalizeDialog key={`${penalizeTarget.employee.id}-${penalizeTarget.initial?.reason ?? ""}`} employee={penalizeTarget.employee} initial={penalizeTarget.initial} onClose={() => setPenalizeTarget(null)} onSaved={() => { setPenalizeTarget(null); setVersion((value) => value + 1); }} />}
    </div>
  );
}

/** Xodim ochilganda: KPI manbalari bo'yicha jamlama va shu oyda yozilgan har bir KPI (qayerdan kelgani). */
function EmployeeDetail({ employee, period, version, onPenalize, onChanged }: { employee: KpiEmployee; period: string; version: number; onPenalize: (initial?: { amount: number; reason: string }) => void; onChanged: () => void }) {
  const [items, setItems] = useState<KpiHistoryItem[] | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let live = true;
    getKpiHistory(period, employee.id)
      .then((rows) => { if (live) { setItems(rows); setError(""); } })
      .catch((err) => { if (live) setError(err instanceof Error ? err.message : "Tarix yuklanmadi."); });
    return () => { live = false; };
  }, [period, employee.id, version]);

  const revert = async (entryId: number) => {
    if (!window.confirm("Olib qöyilgan KPI qaytarilsinmi?")) return;
    try { await removeKpiPenalty(entryId); onChanged(); } catch (err) { setError(err instanceof Error ? err.message : "Qaytarilmadi."); }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {SOURCES.filter((source) => employee[source.key] !== 0).map((source) => (
          <span key={source.key} className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs">
            <span className={`h-2 w-2 rounded-full ${source.bar}`} /><span className="text-gray-500">{source.label}:</span><b className="text-green-700">{signed(employee[source.key])}</b>
          </span>
        ))}
        {employee.penaltyAmount !== 0 && <span className="inline-flex items-center gap-1.5 rounded-lg border border-red-100 bg-red-50 px-3 py-1.5 text-xs"><span className="h-2 w-2 rounded-full bg-red-500" /><span className="text-red-700">Olib qöyilgan:</span><b className="text-red-600">{signed(employee.penaltyAmount)}</b></span>}
        {employee.kpiAmount === 0 && employee.penaltyAmount === 0 && <span className="text-xs text-gray-500">Bu oyda KPI yozilmagan.</span>}
        <button type="button" className={`${secondaryButton} ml-auto`} onClick={() => onPenalize()}><MinusCircle size={14} /> KPI olib qöyiş</button>
      </div>
      {error && <ErrorNote message={error} />}
      {items === null ? <p className="text-xs text-gray-500">Yuklanmoqda…</p> : items.length > 0 && (
        <ul className="divide-y divide-gray-100 rounded-lg border border-gray-200 bg-white text-sm">
          {items.map((item, index) => (
            <li key={`${item.at}-${index}`} className="flex items-center gap-3 px-3 py-2">
              <span className="w-24 shrink-0 text-xs text-gray-500">{item.at ? `${pad2(new Date(item.at).getDate())}.${pad2(new Date(item.at).getMonth() + 1)} ${timeOf(item.at)}` : "—"}</span>
              <span className="min-w-0 flex-1 truncate"><span className="font-semibold text-gray-800">{item.source}</span>{item.detail && <span className="text-gray-500"> · {item.detail}</span>}</span>
              <span className={`shrink-0 font-bold ${item.amount < 0 ? "text-red-600" : "text-green-700"}`}>{signed(item.amount)}</span>
              {item.penalty && item.entryId !== null && <button type="button" onClick={() => void revert(item.entryId as number)} className="shrink-0 text-xs font-semibold text-gray-600 hover:underline">Qaytariş</button>}
              {!item.penalty && item.entryId !== null && item.amount > 0 && <button type="button" onClick={() => onPenalize({ amount: item.amount, reason: `Bekor qilindi: ${item.source}${item.detail ? ` · ${item.detail}` : ""}`.slice(0, 300) })} className="shrink-0 text-xs font-semibold text-red-600 hover:underline">Olib qöyiş</button>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/* ───────────────────────── KPI tarixi ───────────────────────── */

const pad2 = (value: number) => String(value).padStart(2, "0");
const dayKey = (at: string | null) => {
  if (!at) return "Sana yöq";
  const date = new Date(at);
  return `${date.getDate()}-${MONTHS[date.getMonth()]}, ${date.getFullYear()}`;
};
const timeOf = (at: string | null) => (at ? `${pad2(new Date(at).getHours())}:${pad2(new Date(at).getMinutes())}` : "");

function HistoryTab() {
  const [period, setPeriod] = useState(currentPeriod());
  const [userId, setUserId] = useState("");
  const [source, setSource] = useState("");
  const [people, setPeople] = useState<KpiEmployee[]>([]);
  const [items, setItems] = useState<KpiHistoryItem[] | null>(null);
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let live = true;
    getKpi(period).then((result) => { if (live) setPeople(result.employees); }).catch(() => undefined);
    return () => { live = false; };
  }, [period]);
  useEffect(() => {
    let live = true;
    getKpiHistory(period, userId ? Number(userId) : undefined)
      .then((rows) => { if (live) { setItems(rows); setError(""); } })
      .catch((err) => { if (live) setError(err instanceof Error ? err.message : "Tarix yuklanmadi."); });
    return () => { live = false; };
  }, [period, userId, version]);

  const sources = useMemo(() => [...new Set((items ?? []).map((item) => item.source))], [items]);
  const shown = useMemo(() => (items ?? []).filter((item) => !source || item.source === source), [items, source]);
  const summary = useMemo(() => ({
    given: shown.filter((item) => item.amount > 0).reduce((acc, item) => acc + item.amount, 0),
    taken: shown.filter((item) => item.amount < 0).reduce((acc, item) => acc + item.amount, 0),
  }), [shown]);
  const days = useMemo(() => {
    const map = new Map<string, KpiHistoryItem[]>();
    shown.forEach((item) => map.set(dayKey(item.at), [...(map.get(dayKey(item.at)) ?? []), item]));
    return [...map.entries()];
  }, [shown]);

  const revert = async (entryId: number) => {
    if (!window.confirm("Olib qöyilgan KPI qaytarilsinmi?")) return;
    try { await removeKpiPenalty(entryId); setVersion((value) => value + 1); } catch (err) { setError(err instanceof Error ? err.message : "Qaytarilmadi."); }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <MonthNav period={period} onChange={(next) => { setItems(null); setSource(""); setPeriod(next); }} />
        <select value={userId} onChange={(event) => { setItems(null); setSource(""); setUserId(event.target.value); }} className={inputClass} style={{ width: 230 }} aria-label="Xodim böyiça">
          <option value="">Hamma xodimlar</option>
          {people.map((person) => <option key={person.id} value={person.id}>{person.fullName}</option>)}
        </select>
        <select value={source} onChange={(event) => setSource(event.target.value)} className={inputClass} style={{ width: 230 }} aria-label="Iş turi böyiça">
          <option value="">Hamma iş turlari</option>
          {sources.map((name) => <option key={name} value={name}>{name}</option>)}
        </select>
        {items && <span className="ml-auto text-sm text-gray-600">{shown.length} ta yozuv · berilgan <b className="text-green-700">{money(summary.given)}</b>{summary.taken < 0 && <> · olib qöyilgan <b className="text-red-600">{money(summary.taken)}</b></>}</span>}
      </div>
      {error && <ErrorNote message={error} />}
      {items === null ? <p className="text-sm text-gray-500">Yuklanmoqda…</p> : shown.length === 0 ? (
        <EmptyState icon={<Gauge size={22} />} title="Bu oyda KPI yozilmagan" text="KPI summasi belgilangan iş bajarilganda şu yerda körinadi." />
      ) : (
        <div className="space-y-4">
          {days.map(([day, rows]) => (
            <section key={day}>
              <h3 className="mb-1.5 px-1 text-xs font-bold uppercase tracking-wide text-gray-500">{day}</h3>
              <ul className="divide-y divide-gray-100 overflow-hidden rounded-xl border border-gray-200 bg-white">
                {rows.map((item, index) => (
                  <li key={`${item.userId}-${item.at}-${index}`} className="flex items-center gap-4 px-5 py-3">
                    <span className="w-12 shrink-0 text-xs tabular-nums text-gray-500">{timeOf(item.at)}</span>
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-gray-900/10 text-xs font-bold text-gray-700">{initials(item.userName)}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold text-gray-900">{item.userName}</span>
                      <span className="block truncate text-xs text-gray-500">{item.source}{item.detail && ` · ${item.detail}`}</span>
                    </span>
                    {item.penalty && item.entryId !== null && <button type="button" onClick={() => void revert(item.entryId as number)} className="shrink-0 text-xs font-semibold text-gray-600 hover:underline">Qaytariş</button>}
                    <span className={`w-32 shrink-0 text-right font-bold tabular-nums ${item.amount < 0 ? "text-red-600" : "text-green-700"}`}>{signed(item.amount)}</span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
          {items.length >= 200 && <p className="text-xs text-gray-500">Oxirgi 200 ta yozuv körsatilgan; aniqroq köriş uçun xodim yoki iş turini tanlang.</p>}
        </div>
      )}
    </div>
  );
}

function PenalizeDialog({ employee, initial, onClose, onSaved }: { employee: KpiEmployee; initial?: { amount: number; reason: string }; onClose: () => void; onSaved: () => void }) {
  const [amount, setAmount] = useState(initial ? String(initial.amount) : "");
  const [reason, setReason] = useState(initial?.reason ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const value = Number(amount);
    if (!Number.isInteger(value) || value < 1) return setError("Summa 0 dan katta butun son bölsin.");
    if (reason.trim().length < 3) return setError("Sababini yozing (kamida 3 harf).");
    setBusy(true);
    setError("");
    try {
      await penalizeKpi({ userId: employee.id, amount: value, reason: reason.trim() });
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Saqlanmadi.");
      setBusy(false);
    }
  };

  return (
    <Dialog title={`KPI olib qöyiş — ${employee.fullName}`} description="Summa joriy oy KPI’sidan ayriladi. Sabab xodimga ham körinadi. Xato bölsa, xodim oçilganda “Qaytariş” bosiladi." onClose={onClose} onSubmit={submit}>
      <label className="block">
        <span className="mb-1 block text-sm font-semibold text-gray-700">Qança olib qöyiladi (söm)</span>
        <MoneyInput min={1} value={amount} onChange={(event) => setAmount(event.target.value)} className={inputClass} required />
      </label>
      <label className="block">
        <span className="mb-1 block text-sm font-semibold text-gray-700">Sababi</span>
        <input value={reason} maxLength={300} onChange={(event) => setReason(event.target.value)} className={inputClass} placeholder="Masalan: darsga kechikdi" required />
      </label>
      {error && <ErrorNote message={error} />}
      <div className="flex justify-end gap-2">
        <button type="button" className={secondaryButton} onClick={onClose}><X size={14} /> Bekor</button>
        <button type="submit" disabled={busy} className={primaryButton}>Olib qöyiş</button>
      </div>
    </Dialog>
  );
}
