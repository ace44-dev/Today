import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Landmark, Search } from "lucide-react";
import {
  decideCredit, disburseCredit, getCreditProfiles, getCredits, getCreditSettings, reviewCredit, saveCreditSettings, STATUS_CLASS, STATUS_LABEL,
  type CreditLoan, type CreditProfile, type CreditSettings,
} from "../services/creditsApi";
import { getAdminUser } from "../services/auth";
import { ErrorNote } from "./studentUi";
import { Badge, Dialog, EmptyState, inputClass, money, PageHeader, primaryButton, secondaryButton } from "./ui";
import { ROLE_OPTIONS } from "./staffRoles";
import MoneyInput from "../components/MoneyInput";
import { CriteriaList, LoanHistory, LoanProgress } from "../components/CreditParts";

const roleLabel = (role: string) => ROLE_OPTIONS.find((option) => option.value === role)?.label ?? role;

type Tab = "requests" | "loans" | "limits" | "settings";
/** Oylikdan ushlab bo'lmaydigan rollar: sozlamada ko'rsatilmaydi (serverdagi `NO_CREDIT_ROLES`). */
const NEVER = ["superadmin", "support", "tablet", "branch", "student"];

export default function CreditsPage() {
  const role = getAdminUser()?.role;
  const owner = role === "superadmin";
  const chief = role === "chief_accountant";
  const [tab, setTab] = useState<Tab>("requests");
  const tabs: { id: Tab; label: string }[] = [
    { id: "requests", label: "So‘rovlar" }, { id: "loans", label: "Berilganlar" },
    ...(owner ? [{ id: "limits" as Tab, label: "Xodimlar mezonlari" }, { id: "settings" as Tab, label: "Sozlamalar" }] : []),
  ];
  return (
    <div className="space-y-4">
      <PageHeader icon={<Landmark size={22} />} title="Avans / Qarz so‘rovlari" description="Xodim so‘raydi → Bosh moliyaçi ko‘rib çiqadi → Yoshulli tasdiqlaydi → pul beriladi. Qaytariş har oy oylikdan avtomatik uşlanadi." />
      <div role="tablist" className="flex flex-wrap gap-1 rounded-xl border border-gray-200 bg-white p-1">
        {tabs.map((item) => (
          <button key={item.id} type="button" role="tab" aria-selected={tab === item.id} onClick={() => setTab(item.id)}
            className={`min-h-10 flex-1 rounded-lg px-3 text-sm font-semibold transition sm:flex-none sm:px-5 ${tab === item.id ? "bg-gray-900 text-white" : "text-gray-600 hover:bg-gray-100"}`}>{item.label}</button>
        ))}
      </div>
      {tab === "requests" ? <LoansTab key="requests" mode="requests" owner={owner} chief={chief} /> : tab === "loans" ? <LoansTab key="loans" mode="loans" owner={owner} chief={chief} /> : tab === "limits" ? <LimitsTab /> : <SettingsTab />}
    </div>
  );
}

function LoansTab({ mode, owner, chief }: { mode: "requests" | "loans"; owner: boolean; chief: boolean }) {
  const [loans, setLoans] = useState<CreditLoan[] | null>(null);
  const [error, setError] = useState("");
  const [dialog, setDialog] = useState<{ kind: Kind; loan: CreditLoan } | null>(null);
  const load = useCallback(() => { getCredits().then((rows) => { setLoans(rows); setError(""); }).catch((err) => setError(err instanceof Error ? err.message : "Yuklanmadi.")); }, []);
  useEffect(() => { load(); }, [load]);

  const open = (status: CreditLoan["status"]) => status === "pending" || status === "reviewed" || status === "approved";
  const shown = (loans ?? []).filter((loan) => (mode === "requests" ? open(loan.status) : !open(loan.status)));
  return (
    <>
      <ErrorNote message={error} />
      {!loans && !error && <p className="py-10 text-center text-sm text-gray-400">Yuklanmoqda…</p>}
      {loans && shown.length === 0 && <div className="rounded-xl border border-gray-200 bg-white"><EmptyState icon={<Landmark size={28} />} title={mode === "requests" ? "Yangi so‘rov yöq" : "Berilgan avans yöq"} text={mode === "requests" ? "Xodimlar so‘rov yuborganda shu yerda chiqadi." : "Berilgan avanslar shu yerda ko‘rinadi."} /></div>}
      <div className="space-y-3">
        {shown.map((loan) => (
          <article key={loan.id} className="rounded-2xl border border-gray-200 bg-white p-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <strong className="text-gray-900">{loan.fullName}</strong>
                <div className="text-xs text-gray-500">{roleLabel(loan.role)}{loan.filialName ? ` · ${loan.filialName}` : ""} · eng köpi {money(loan.limitAmount)}</div>
              </div>
              <Badge className={STATUS_CLASS[loan.status]}>{STATUS_LABEL[loan.status]}</Badge>
            </div>
            <div className="mt-2 text-lg font-bold text-gray-900">{money(loan.amount)} <small className="text-sm font-medium text-gray-500">· {loan.months} oy{loan.amount !== loan.requestedAmount ? ` (so‘ralgan: ${money(loan.requestedAmount)})` : ""}</small></div>
            {loan.reason && <p className="mt-1 text-sm text-gray-600">Sabab: {loan.reason}</p>}
            {(loan.status === "active" || loan.status === "paid") && <div className="mt-3"><LoanProgress loan={loan} /></div>}
            {loan.snapshot?.criteria && <details className="mt-2" open={loan.status === "pending" || loan.status === "reviewed"}><summary className="cursor-pointer text-sm font-semibold text-gray-600">So‘rov paytidagi mezonlar</summary><div className="mt-2"><CriteriaList criteria={loan.snapshot.criteria} /></div></details>}
            {loan.reviewNote && <p className="mt-1 text-sm text-gray-600">Bosh moliyaçi izohi: {loan.reviewNote}</p>}
            <LoanHistory events={loan.events} />
            <div className="mt-3 flex flex-wrap gap-2">
              {chief && loan.status === "pending" && <><button type="button" onClick={() => setDialog({ kind: "review", loan })} className={primaryButton}>Ma’qullaş (Yoshulliga)</button><button type="button" onClick={() => setDialog({ kind: "reviewReject", loan })} className={secondaryButton}>Rad etiş</button></>}
              {owner && loan.status === "reviewed" && <><button type="button" onClick={() => setDialog({ kind: "approve", loan })} className={primaryButton}>Tasdiqlaş</button><button type="button" onClick={() => setDialog({ kind: "reject", loan })} className={secondaryButton}>Rad etiş</button></>}
              {owner && loan.status === "pending" && <><span className="self-center text-sm text-amber-700">Bosh moliyaçi ko‘rib çiqmoqda</span><button type="button" onClick={() => setDialog({ kind: "reject", loan })} className={secondaryButton}>Rad etiş</button></>}
              {loan.status === "approved" && <button type="button" onClick={() => setDialog({ kind: "pay", loan })} className={primaryButton}>Pulni berish</button>}
            </div>
          </article>
        ))}
      </div>
      {dialog && <ActionDialog {...dialog} onClose={() => setDialog(null)} onDone={() => { setDialog(null); load(); }} />}
    </>
  );
}

type Kind = "review" | "reviewReject" | "approve" | "reject" | "pay";

function ActionDialog({ kind, loan, onClose, onDone }: { kind: Kind; loan: CreditLoan; onClose: () => void; onDone: () => void }) {
  const [amount, setAmount] = useState(loan.amount);
  const [months, setMonths] = useState(loan.months);
  const [note, setNote] = useState("");
  const [method, setMethod] = useState<"cash" | "card">("cash");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true); setError("");
    try {
      if (kind === "pay") await disburseCredit(loan.id, method);
      else if (kind === "review" || kind === "reviewReject") await reviewCredit(loan.id, { decision: kind === "review" ? "approved" : "rejected", note });
      else await decideCredit(loan.id, kind === "approve" ? { decision: "approved", amount, months, note } : { decision: "rejected", note });
      onDone();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Bajarib bölmadi."); setSaving(false); }
  }
  const title = kind === "review" ? "Ma’qullaş va Yoshulliga yuboriş" : kind === "approve" ? "Avansni tasdiqlaş" : kind === "reject" || kind === "reviewReject" ? "So‘rovni rad etiş" : "Avansni beriş";
  const rejecting = kind === "reject" || kind === "reviewReject";
  return (
    <Dialog title={title} description={`${loan.fullName}: ${money(loan.amount)}, ${loan.months} oy`} onClose={onClose} onSubmit={submit}>
      {kind === "approve" && (
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm font-semibold text-gray-700">Summa<div className="mt-1"><MoneyInput value={amount} min={0} max={loan.requestedAmount} onChange={(event) => setAmount(Number(event.target.value) || 0)} className={inputClass} /></div><small className="font-normal text-gray-500">So‘ralganidan ko‘p bölmaydi</small></label>
          <label className="text-sm font-semibold text-gray-700">Muddat (oy)<input type="number" min={1} max={36} value={months} onChange={(event) => setMonths(Number(event.target.value) || 1)} className={`${inputClass} mt-1`} /></label>
        </div>
      )}
      {kind === "pay" && (
        <fieldset className="flex gap-3 text-sm">
          {(["cash", "card"] as const).map((value) => (
            <label key={value} className="flex items-center gap-2"><input type="radio" checked={method === value} onChange={() => setMethod(value)} className="accent-green-600" />{value === "cash" ? "Naqd" : "Karta"}</label>
          ))}
        </fieldset>
      )}
      {kind !== "pay" && (
        <label className="block text-sm font-semibold text-gray-700">{rejecting ? "Rad etiş sababi" : "Izoh (ixtiyoriy)"}
          <textarea value={note} onChange={(event) => setNote(event.target.value)} required={rejecting} minLength={rejecting ? 3 : undefined} maxLength={500} rows={2} className={`${inputClass} mt-1 h-auto py-2`} />
        </label>
      )}
      {kind === "pay" && <p className="text-sm text-gray-600">Qaytarish keyingi oy oyligidan boshlanadi. Naqd pul berilsa, kassangizdan chiqim bölib yoziladi.</p>}
      {error && <p className="text-sm text-red-600">{error}</p>}
      <button type="submit" disabled={saving} className={`${primaryButton} w-full`}>{saving ? "…" : title}</button>
    </Dialog>
  );
}

function LimitsTab() {
  const [rows, setRows] = useState<CreditProfile[] | null>(null);
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [open, setOpen] = useState<number | null>(null);
  useEffect(() => { getCreditProfiles().then(setRows).catch((err) => setError(err instanceof Error ? err.message : "Yuklanmadi.")); }, []);
  const shown = useMemo(() => (rows ?? []).filter((row) => `${row.fullName} ${roleLabel(row.role)}`.toLowerCase().includes(query.trim().toLowerCase())), [rows, query]);
  return (
    <>
      <ErrorNote message={error} />
      <div className="relative max-w-sm"><Search size={16} className="pointer-events-none absolute left-3 top-3 text-gray-400" /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Xodim qidirish" className={`${inputClass} pl-9`} /></div>
      {!rows && !error && <p className="py-10 text-center text-sm text-gray-400">Hisoblanmoqda…</p>}
      {rows && (
        <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="border-b border-gray-200 bg-gray-50 text-xs uppercase text-gray-500"><tr><th className="px-4 py-3">Xodim</th><th className="px-4 py-3">Mezonlar</th><th className="px-4 py-3 text-right">Oylik asosi</th><th className="px-4 py-3 text-right">Eng köpi</th><th className="px-4 py-3">Holat</th></tr></thead>
            <tbody className="divide-y divide-gray-100">
              {shown.map((row) => (
                <tr key={row.userId} onClick={() => setOpen(open === row.userId ? null : row.userId)} className="cursor-pointer align-top hover:bg-gray-50">
                  <td className="px-4 py-3"><b className="text-gray-900">{row.fullName}</b><div className="text-xs text-gray-500">{roleLabel(row.role)} · {row.tenureMonths} oy</div>
                    {open === row.userId && <div className="mt-3 max-w-md" onClick={(event) => event.stopPropagation()}><CriteriaList criteria={row.criteria} /></div>}</td>
                  <td className="px-4 py-3 whitespace-nowrap">{row.criteria.map((c) => <span key={c.key} title={`${c.label}: ${c.detail}`} className={`mr-1 inline-grid h-5 w-5 place-items-center rounded-full text-xs font-bold ${c.ok === null ? "bg-gray-100 text-gray-400" : c.ok ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"}`}>{c.ok === null ? "–" : c.ok ? "✓" : "✕"}</span>)}</td>
                  <td className="px-4 py-3 text-right">{row.basis ? money(row.basis) : "—"}</td>
                  <td className="px-4 py-3 text-right font-semibold">{row.eligible ? money(row.limit) : "—"}</td>
                  <td className="px-4 py-3">{row.eligible ? <Badge className="bg-green-50 text-green-700">Olishi mumkin</Badge> : <small className="text-gray-500">{row.reasons[0]}</small>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

function SettingsTab() {
  const [settings, setSettings] = useState<CreditSettings | null>(null);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  useEffect(() => { getCreditSettings().then(setSettings).catch((err) => setError(err instanceof Error ? err.message : "Yuklanmadi.")); }, []);
  if (!settings) return <><ErrorNote message={error} />{!error && <p className="py-10 text-center text-sm text-gray-400">Yuklanmoqda…</p>}</>;
  const set = <K extends keyof CreditSettings>(key: K, value: CreditSettings[K]) => { setSettings({ ...settings, [key]: value }); setSaved(false); };
  const toggleRole = (value: string) => set("disabledRoles", settings.disabledRoles.includes(value) ? settings.disabledRoles.filter((item) => item !== value) : [...settings.disabledRoles, value]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!settings) return;
    setSaving(true); setError("");
    try { setSettings(await saveCreditSettings(settings)); setSaved(true); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Saqlanmadi."); }
    finally { setSaving(false); }
  }
  const number = (value: number, onChange: (next: number) => void, props: { min: number; max: number; step?: number }) => (
    <input type="number" value={value} onChange={(event) => onChange(Number(event.target.value))} className={`${inputClass} mt-1`} {...props} />
  );
  return (
    <form onSubmit={submit} className="space-y-5 rounded-2xl border border-gray-200 bg-white p-5">
      <ErrorNote message={error} />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <label className="text-sm font-semibold text-gray-700">Kamida ishlagan muddat (oy){number(settings.minTenureMonths, (v) => set("minTenureMonths", v), { min: 0, max: 120 })}</label>
        <label className="text-sm font-semibold text-gray-700">Jarimalar oylikning necha % idan oshmasin (so‘nggi 3 oy){number(settings.maxFineShare, (v) => set("maxFineShare", v), { min: 0, max: 100 })}</label>
        <label className="text-sm font-semibold text-gray-700">KPI kamida (söm, so‘nggi 3 oy){number(settings.minKpi, (v) => set("minKpi", v), { min: -1_000_000_000, max: 1_000_000_000, step: 1000 })}</label>
        <label className="text-sm font-semibold text-gray-700">Eng uzoq muddat (oy){number(settings.maxMonths, (v) => set("maxMonths", v), { min: 1, max: 36 })}</label>
        <label className="text-sm font-semibold text-gray-700">Eng köp summa: oylikning necha baravari{number(settings.maxMultiplier, (v) => set("maxMultiplier", v), { min: 0.1, max: 10, step: 0.1 })}</label>
      </div>
      <fieldset>
        <legend className="mb-1 text-sm font-semibold text-gray-700">Avans berilmaydigan lavozimlar</legend>
        <div className="grid gap-1 sm:grid-cols-2 lg:grid-cols-3">
          {ROLE_OPTIONS.filter((option) => !NEVER.includes(option.value)).map((option) => (
            <label key={option.value} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={settings.disabledRoles.includes(option.value)} onChange={() => toggleRole(option.value)} className="accent-green-600" />{option.label}</label>
          ))}
        </div>
      </fieldset>
      <div className="flex items-center gap-3"><button type="submit" disabled={saving} className={primaryButton}>{saving ? "Saqlanmoqda…" : "Saqlash"}</button>{saved && <span className="text-sm text-green-700">Saqlandi</span>}</div>
    </form>
  );
}
