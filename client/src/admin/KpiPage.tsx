import { Fragment, useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { ChevronDown, Gauge, Pencil, X } from "lucide-react";
import { clearKpiRating, getKpi, getKpiHistory, getKpiRules, saveKpiSettings, setKpiRating, setKpiSalary, updateKpiRule, type KpiEmployee, type KpiHistoryItem, type KpiOverview, type KpiRating, type KpiRule, type KpiSetting } from "../services/kpiApi";
import { ErrorNote } from "./studentUi";
import { Badge, Dialog, EmptyState, inputClass, money, PageHeader, primaryButton, secondaryButton } from "./ui";
import MoneyInput from '../components/MoneyInput';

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

const autoOf = (item: KpiEmployee) => item.resultsAmount + item.eventsAmount + item.attendanceAmount + item.ledgerAmount;
const totalOf = (item: KpiEmployee) => item.baseSalary + (item.amount ?? 0) + autoOf(item);
const signed = (value: number) => (value === 0 ? "—" : `${value > 0 ? "+" : ""}${money(value)}`);

type Tab = "employees" | "rules" | "history" | "ratings";
const TABS: { id: Tab; label: string; hint: string }[] = [
  { id: "employees", label: "Xodimlar", hint: "Kim qancha KPI yig‘di" },
  { id: "rules", label: "Qoidalar", hint: "Qaysi ishga qancha" },
  { id: "history", label: "Tarix", hint: "KPI qayerdan kelgan" },
  { id: "ratings", label: "Qo‘lda baho", hint: "Oyiga bir marta, rol bo‘yicha" },
];

export default function KpiPage() {
  const [period, setPeriod] = useState(currentPeriod());
  const [data, setData] = useState<KpiOverview | null>(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<Tab>("employees");
  const [roleFilter, setRoleFilter] = useState("");
  const [open, setOpen] = useState<number | null>(null);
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
      earning: all.filter((item) => autoOf(item) !== 0 || item.amount).length,
      kpi: all.reduce((acc, item) => acc + autoOf(item) + (item.amount ?? 0), 0),
      payroll: all.reduce((acc, item) => acc + totalOf(item), 0),
    };
  }, [data]);

  return (
    <div className="space-y-4">
      <PageHeader
        icon={<Gauge size={22} />}
        title="KPI"
        description="Jami = oylik + ishlar uchun KPI + qo‘lda baho. Qaysi ishga qancha berilishini “Qoidalar” bo‘limida belgilaysiz."
        actions={<input type="month" value={period} max={currentPeriod()} onChange={(event) => event.target.value && setPeriod(event.target.value)} className={inputClass} style={{ width: 176 }} aria-label="Davr" />}
      />
      {error && <ErrorNote message={error} />}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          ["Xodimlar", summary.total, "text-gray-900"],
          ["KPI olganlar", `${summary.earning} / ${summary.total}`, "text-gray-900"],
          ["Jami KPI", money(summary.kpi), "text-green-700"],
          ["Jami to‘lov (oylik bilan)", money(summary.payroll), "text-gray-900"],
        ].map(([label, value, tone]) => (
          <div key={String(label)} className="rounded-xl border border-gray-200 bg-white px-4 py-3">
            <div className="text-xs font-semibold uppercase tracking-wide text-gray-500">{label}</div>
            <div className={`mt-0.5 text-xl font-bold ${tone}`}>{value}</div>
          </div>
        ))}
      </div>

      <div role="tablist" className="flex flex-wrap gap-1 rounded-xl border border-gray-200 bg-white p-1">
        {TABS.map((item) => (
          <button key={item.id} type="button" role="tab" aria-selected={tab === item.id} onClick={() => setTab(item.id)} title={item.hint}
            className={`min-h-10 flex-1 rounded-lg px-3 text-sm font-semibold transition sm:flex-none sm:px-5 ${tab === item.id ? "bg-gray-900 text-white" : "text-gray-600 hover:bg-gray-100"}`}>
            {item.label}
          </button>
        ))}
        {tab === "employees" && (
          <select value={roleFilter} onChange={(event) => setRoleFilter(event.target.value)} className={`${inputClass} ml-auto`} style={{ width: 176 }} aria-label="Rol bo‘yicha">
            <option value="">Barcha rollar</option>
            {(data?.settings ?? []).map((item) => <option key={item.role} value={item.role}>{ROLE_LABELS[item.role] ?? item.role}</option>)}
          </select>
        )}
      </div>

      {tab === "employees" && (
        employees.length === 0 ? (
          <EmptyState icon={<Gauge size={22} />} title="Xodim topilmadi" text="Bu filtr bo‘yicha faol xodim yo‘q." />
        ) : (
          <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
            <table className="w-full table-fixed text-left text-sm">
              <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
                <tr>
                  <th className="w-[34%] px-4 py-2.5">Xodim</th>
                  <th className="w-[16%] px-3 py-2.5 text-right">Oylik</th>
                  <th className="w-[16%] px-3 py-2.5 text-right">Ishlar uchun KPI</th>
                  <th className="w-[16%] px-3 py-2.5 text-right">Qo‘lda baho</th>
                  <th className="w-[18%] px-4 py-2.5 text-right">Jami</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {employees.map((employee) => {
                  const meta = RATINGS.find((item) => item.value === employee.rating);
                  const expanded = open === employee.id;
                  const parts: [string, number][] = [
                    ["Natijalar", employee.resultsAmount], ["Tadbirlar", employee.eventsAmount],
                    ["Davomat", employee.attendanceAmount], ["Anketa va varaqlar", employee.ledgerAmount],
                  ];
                  return (
                    <Fragment key={employee.id}>
                      <tr onClick={() => setOpen(expanded ? null : employee.id)} className="cursor-pointer hover:bg-gray-50">
                        <td className="px-4 py-2.5">
                          <div className="flex items-center gap-2">
                            <ChevronDown size={14} className={`shrink-0 text-gray-400 transition ${expanded ? "" : "-rotate-90"}`} />
                            <div className="min-w-0">
                              <div className="truncate font-semibold text-gray-900">{employee.fullName}</div>
                              <div className="text-xs text-gray-500">{ROLE_LABELS[employee.role] ?? employee.role}</div>
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-right text-gray-700">{money(employee.baseSalary)}</td>
                        <td className="px-3 py-2.5 text-right font-semibold text-green-700">{signed(autoOf(employee))}</td>
                        <td className="px-3 py-2.5 text-right">
                          {meta ? <><Badge className={meta.badge}>{meta.label}</Badge><div className="mt-0.5 text-xs font-semibold text-green-700">+{money(employee.amount ?? 0)}</div></> : <span className="text-gray-400">—</span>}
                        </td>
                        <td className="px-4 py-2.5 text-right font-bold text-gray-900">{money(totalOf(employee))}</td>
                      </tr>
                      {expanded && (
                        <tr className="bg-gray-50/70">
                          <td colSpan={5} className="px-4 py-3">
                            <div className="flex flex-wrap items-center gap-2">
                              {parts.map(([label, value]) => (
                                <span key={label} className="rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs">
                                  <span className="text-gray-500">{label}: </span><b className={value === 0 ? "text-gray-400" : value > 0 ? "text-green-700" : "text-red-600"}>{signed(value)}</b>
                                </span>
                              ))}
                              {employee.note && <span className="text-xs text-gray-500">Izoh: {employee.note}</span>}
                              <button type="button" className={`${secondaryButton} ml-auto`} onClick={(event) => { event.stopPropagation(); setRateTarget(employee); }}>{employee.rating ? "Bahoni o‘zgartirish" : "Qo‘lda baho / oylik"}</button>
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )
      )}

      {tab === "rules" && <RulesTab />}
      {tab === "history" && <HistoryTab period={period} employees={data?.employees ?? []} />}

      {tab === "ratings" && (
        <div className="space-y-2">
          <p className="text-sm text-gray-600">Oyiga bir marta xodimga “yaxshi, o‘rtacha, yomon” baho qo‘yilsa, rol bo‘yicha shu summa KPI sifatida qo‘shiladi. Bahoni “Xodimlar” bo‘limida qatorni ochib qo‘yasiz. Pastda har rol uchun summalar.</p>
          <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
            <table className="w-full table-fixed text-left text-sm">
              <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
                <tr><th className="w-[22%] px-4 py-2.5">Rol</th><th className="w-[13%] px-3 py-2.5 text-right">Yaxshi</th><th className="w-[13%] px-3 py-2.5 text-right">O‘rtacha</th><th className="w-[13%] px-3 py-2.5 text-right">Yomon</th><th className="px-4 py-2.5">Vazifalar</th><th className="w-32 px-4 py-2.5" /></tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {(data?.settings ?? []).map((setting) => (
                  <tr key={setting.role}>
                    <td className="px-4 py-2.5 font-semibold text-gray-900">{ROLE_LABELS[setting.role] ?? setting.role}</td>
                    <td className="px-3 py-2.5 text-right font-bold text-green-700">{money(setting.goodAmount)}</td>
                    <td className="px-3 py-2.5 text-right font-bold text-amber-700">{money(setting.averageAmount)}</td>
                    <td className="px-3 py-2.5 text-right font-bold text-red-700">{money(setting.badAmount)}</td>
                    <td className="truncate px-4 py-2.5 text-gray-500" title={setting.duties}>{setting.duties || "Kiritilmagan"}</td>
                    <td className="px-4 py-2.5 text-right"><button type="button" className={secondaryButton} onClick={() => setSettingTarget(setting)}><Pencil size={14} /> Tahrirlash</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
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

function RuleRow({ rule, onSaved }: { rule: KpiRule; onSaved: () => void }) {
  const [amount, setAmount] = useState(String(rule.amount));
  const [active, setActive] = useState(rule.active);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const dirty = Number(amount) !== rule.amount || active !== rule.active;

  const save = async () => {
    const value = Number(amount);
    if (!Number.isInteger(value) || value < 0) return setError("Summa butun va manfiy bo‘lmagan son bo‘lsin.");
    setBusy(true);
    setError("");
    try {
      await updateKpiRule(rule.key, { amount: value, active });
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Saqlanmadi.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={`flex flex-wrap items-center gap-3 px-4 py-3 ${active ? "" : "opacity-60"}`}>
      <div className="min-w-0 flex-1 basis-40">
        <div className="font-semibold text-gray-900">{rule.label}</div>
        <div className="text-xs text-gray-500">{rule.hint}</div>
        {error && <div className="mt-1 text-xs font-semibold text-red-600">{error}</div>}
      </div>
      <MoneyInput min={0} value={amount} onChange={(event) => setAmount(event.target.value)} className={`${inputClass} text-right`} style={{ width: 132 }} aria-label={`${rule.label}: summa`} />
      <label className="flex items-center gap-1.5 text-xs font-semibold text-gray-600">
        <input type="checkbox" checked={active} onChange={(event) => setActive(event.target.checked)} className="h-4 w-4 accent-green-600" /> Faol
      </label>
      <button type="button" disabled={!dirty || busy} onClick={() => void save()} className={`${primaryButton} w-20 justify-center disabled:opacity-40`}>{busy ? "…" : "Saqlash"}</button>
    </div>
  );
}

function RulesTab() {
  const [rules, setRules] = useState<KpiRule[] | null>(null);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    try { setError(""); setRules(await getKpiRules()); } catch (err) { setError(err instanceof Error ? err.message : "Qoidalar yuklanmadi."); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const groups = useMemo(() => {
    const map = new Map<string, KpiRule[]>();
    (rules ?? []).forEach((rule) => map.set(rule.role, [...(map.get(rule.role) ?? []), rule]));
    return [...map.entries()];
  }, [rules]);

  return (
    <div className="space-y-3">
      <p className="text-sm text-gray-600">Har bir ish bajarilganda xodimga shu summa KPI sifatida yoziladi. Summa 0 bo‘lsa yoki “Faol” o‘chirilsa, KPI yozilmaydi. Yangi summa faqat keyingi ishlarga ta’sir qiladi, o‘tganlar o‘zgarmaydi.</p>
      {error && <ErrorNote message={error} />}
      {rules === null ? <p className="text-sm text-gray-500">Yuklanmoqda…</p> : (
        <div className="grid items-start gap-4 xl:grid-cols-2">
          {groups.map(([role, items]) => (
            <section key={role} className="overflow-hidden rounded-xl border border-gray-200 bg-white">
              <h3 className="border-b border-gray-100 bg-gray-50 px-4 py-2.5 text-sm font-bold text-gray-800">{ROLE_LABELS[role] ?? role}</h3>
              <div className="divide-y divide-gray-100">{items.map((rule) => <RuleRow key={rule.key} rule={rule} onSaved={load} />)}</div>
            </section>
          ))}
          <section className="rounded-xl border border-dashed border-gray-300 bg-white px-4 py-3 text-sm text-gray-600">
            <h3 className="mb-1 font-bold text-gray-800">Tadbirlar</h3>
            Tadbirdagi har rol uchun KPI summasi tadbirni yaratganda shu tadbirning o‘zida belgilanadi (“Tadbirlar” bo‘limi).
          </section>
        </div>
      )}
    </div>
  );
}

function HistoryTab({ period, employees }: { period: string; employees: KpiEmployee[] }) {
  const [userId, setUserId] = useState("");
  const [items, setItems] = useState<KpiHistoryItem[] | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let live = true;
    setItems(null);
    getKpiHistory(period, userId ? Number(userId) : undefined)
      .then((rows) => { if (live) { setItems(rows); setError(""); } })
      .catch((err) => { if (live) setError(err instanceof Error ? err.message : "Tarix yuklanmadi."); });
    return () => { live = false; };
  }, [period, userId]);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <p className="min-w-0 flex-1 text-sm text-gray-600">{periodLabel(period)} oyida KPI yozilgan ishlar (oxirgi 200 ta).</p>
        <select value={userId} onChange={(event) => setUserId(event.target.value)} className={inputClass} style={{ width: 224 }} aria-label="Xodim bo‘yicha">
          <option value="">Hamma xodimlar</option>
          {employees.map((employee) => <option key={employee.id} value={employee.id}>{employee.fullName}</option>)}
        </select>
      </div>
      {error && <ErrorNote message={error} />}
      {items === null ? <p className="text-sm text-gray-500">Yuklanmoqda…</p> : items.length === 0 ? (
        <EmptyState icon={<Gauge size={22} />} title="Bu oyda KPI yozilmagan" text="Qoidalarda summa belgilangan ishlar bajarilganda shu yerda ko‘rinadi." />
      ) : (
        <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
          <table className="w-full table-fixed text-left text-sm">
            <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
              <tr><th className="w-[16%] px-4 py-2.5">Sana</th><th className="w-[24%] px-3 py-2.5">Xodim</th><th className="w-[22%] px-3 py-2.5">Nima uchun</th><th className="px-3 py-2.5">Tafsilot</th><th className="w-[14%] px-4 py-2.5 text-right">KPI</th></tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {items.map((item, index) => (
                <tr key={`${item.userId}-${item.at}-${index}`}>
                  <td className="px-4 py-2.5 text-gray-600">{item.at ? new Date(item.at).toLocaleDateString("uz-UZ", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "—"}</td>
                  <td className="truncate px-3 py-2.5 font-semibold text-gray-900">{item.userName}</td>
                  <td className="truncate px-3 py-2.5 text-gray-700">{item.source}</td>
                  <td className="truncate px-3 py-2.5 text-gray-500" title={item.detail}>{item.detail || "—"}</td>
                  <td className={`px-4 py-2.5 text-right font-bold ${item.amount < 0 ? "text-red-600" : "text-green-700"}`}>{signed(item.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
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
          <MoneyInput min={0} value={salary} onChange={(event) => setSalary(event.target.value)} className={inputClass} />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-semibold text-gray-700">KPI summasi (so‘m)</span>
          <MoneyInput min={0} value={amount} onChange={(event) => setAmount(event.target.value)} className={inputClass} placeholder="Bahoni tanlang" />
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
      <MoneyInput min={0} value={value} onChange={(event) => set(event.target.value)} className={inputClass} />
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
