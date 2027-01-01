import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import MonthSwitch from "../admin/MonthSwitch";
import { Banknote, HandCoins, Search } from "lucide-react";
import MoneyInput from "../components/MoneyInput";
import { getUserRole } from "../services/auth";
import { cancelPayout, createPayout, getPayslips, type Payout, type Payslip, type PayslipList } from "../services/financeControlApi";
import { payProjectTeacher } from "../services/projectsApi";
import { ErrorNote } from "../admin/studentUi";
import { Badge, ConfirmDialog, Dialog, PageHeader, inputClass, money, primaryButton, secondaryButton } from "../admin/ui";
import { hasText } from "../lib/alphabetFold";

const ROLE: Record<string, string> = {
  manager: "Menejer", head_manager: "Bosh menejer", accountant: "Moliyaçi", chief_accountant: "Bosh moliyaçi", teacher: "Öqituvçi",
  support_teacher: "Support öqituvçi", head_teacher: "Bosh öqituvçi", examiner: "Imtihonçi", author: "Savol tuzuvçi", hr: "HR",
  yurist: "Yurist", warehouse: "Ombor", publisher: "Naşriyot",
};
const KIND = { advance: "Avans", salary: "Oylik" } as const;
const thisMonth = () => new Date().toISOString().slice(0, 7);

/**
 * Oylik berish: har xodimning oy varaqasi (oylik − jarimalar + darslar uchun + KPI) va berilgan avans/oylik.
 * Pul berish huquqi: superadmin, bosh moliyachi va filialda huquq berilgan bitta moliyachi. Har berish yozib qo'yiladi.
 */
export default function PayoutsPage() {
  const admin = ["superadmin", "chief_accountant"].includes(getUserRole() ?? "");
  const [month, setMonth] = useState(thisMonth);
  const [data, setData] = useState<PayslipList | null>(null);
  const [query, setQuery] = useState("");
  const [paying, setPaying] = useState<Payslip | null>(null);
  const [cancelling, setCancelling] = useState<Payout | null>(null);
  const [projectPay, setProjectPay] = useState<Payslip | null>(null);
  const [projectBusy, setProjectBusy] = useState(false);
  const [projectError, setProjectError] = useState("");
  const [error, setError] = useState("");
  const load = useCallback(() => {
    getPayslips(month).then((d) => { setData(d); setError(""); }).catch((e: Error) => setError(e.message));
  }, [month]);
  useEffect(load, [load]);
  const hasProject = (data?.items ?? []).some((r) => r.project && r.project.now + r.project.later > 0);
  const items = useMemo(() => (data?.items ?? []).filter((r) => hasText(r.fullName, query.trim().toLowerCase())), [data, query]);

  return (
    <div>
      <PageHeader icon={<Banknote size={20} />} title="Oylik beriş"
        description="Har xodimga oyda qança tegişi: oylik (jarimalar ayirilgan) + darslar uçun + KPI. Berilgan avans va oylik ayirilib, qolgani körinadi. Har beriş yozib qöyiladi." />
      <ErrorNote message={error} />
      {data && !data.canPay && <p className="mb-4 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">Sizda oylik beriş huquqi yöq: faqat körasiz. Huquqni Yoshulli yoki bosh moliyaçi «Kassa» bölimida beradi.</p>}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <MonthSwitch value={month} onChange={setMonth} />
        <div className="relative min-w-[220px] flex-1">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input className={`${inputClass} pl-9`} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Xodim ismi böyiça qidiriş" aria-label="Qidiriş" />
        </div>
      </div>
      {data && (
        <div className="mb-3 grid gap-3 sm:grid-cols-3">
          {([["Jami tegişli", data.totals.total], ["Berilgan", data.totals.paid], ["Qolgan", data.totals.remaining]] as const).map(([label, value]) => (
            <div key={label} className="rounded-2xl border border-gray-200 bg-white px-4 py-3"><div className="text-xs text-gray-500">{label}</div><div className="mt-1 text-lg font-bold tabular-nums">{money(value)}</div></div>
          ))}
        </div>
      )}
      <div className="overflow-x-auto rounded-2xl border border-gray-200 bg-white">
        <table className="sticky-last w-full min-w-[1080px] whitespace-nowrap text-sm">
          <thead className="bg-gray-50 text-left text-xs text-gray-500">
            <tr><th className="px-4 py-2.5">Xodim</th><th className="px-3 py-2.5 text-right">Oylik</th>
              {hasProject && <th className="px-3 py-2.5 text-right" title="Davlat loyihasi ulushi oylikka qöşilmaydi: alohida beriladi">2+6 ulushi</th>}<th className="px-3 py-2.5 text-right">Jarima va ushlanma</th>
              <th className="px-3 py-2.5 text-right" title="Faqat öqituvçi va supportda">Darslar uçun</th><th className="px-3 py-2.5 text-right">KPI</th><th className="px-3 py-2.5 text-right" title="Avans / qarz böyiça şu oy oylikdan uşlanadigan qism">Avans / Qarz</th><th className="px-3 py-2.5 text-right">Jami</th>
              <th className="px-3 py-2.5 text-right">Berilgan</th><th className="px-3 py-2.5 text-right">Qolgan</th>
              <th className="px-4 py-2.5" /></tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {items.map((r) => (
              <tr key={r.userId}>
                <td className="px-4 py-2.5"><b className="text-gray-900">{r.fullName}</b><span className="block text-xs text-gray-500">{ROLE[r.role] ?? r.role}{r.filialName ? ` · ${r.filialName}` : ""}{r.payrollStatus ? "" : r.base > 0 ? " · HR hisobi hali yöq" : ""}</span></td>
                <td className="px-3 py-2.5 text-right tabular-nums">{money(r.base)}</td>
                {hasProject && <td className="px-3 py-2.5 text-right tabular-nums">
                  {r.project && r.project.now > 0 && <span className="block font-semibold text-gray-900">hozir {money(r.project.now)}</span>}
                  {r.project && r.project.later > 0 && <span className="block text-xs text-amber-700" title="Davr tugagan, davlat yoki öquvçi puli hali tuşmagan">pul tuşgaç {money(r.project.later)}</span>}
                  {(!r.project || r.project.now + r.project.later <= 0) && "—"}
                  {data?.canPay && r.project && r.project.now > 0 && <button type="button" className="mt-1 text-xs font-semibold text-green-700 hover:underline" onClick={() => { setProjectError(""); setProjectPay(r); }}>2+6 ulushini beriş</button>}
                </td>}
                <td className="px-3 py-2.5 text-right tabular-nums text-red-600">{r.fines > 0 ? `− ${money(r.fines)}` : "—"}</td>
                <td className="px-3 py-2.5 text-right tabular-nums">{r.lessonPay === null ? "" : r.lessonPay > 0 ? money(r.lessonPay) : "—"}</td>
                <td className="px-3 py-2.5 text-right tabular-nums text-green-700">{r.kpi > 0 ? `+ ${money(r.kpi)}` : r.kpiHint ? <span className="text-xs font-normal text-gray-500">{r.kpiHint}</span> : "—"}</td>
                <td className="px-3 py-2.5 text-right tabular-nums text-red-600">{r.loan > 0 ? `− ${money(r.loan)}` : "—"}</td>
                <td className="px-3 py-2.5 text-right font-semibold tabular-nums">{money(r.total)}</td>
                <td className="px-3 py-2.5 text-right tabular-nums">{r.paid > 0 ? money(r.paid) : "—"}{r.advance > 0 && <span className="block text-xs text-gray-500">avans {money(r.advance)}</span>}</td>
                <td className={`px-3 py-2.5 text-right font-bold tabular-nums ${r.remaining > 0 ? "text-gray-900" : "text-green-700"}`}>{r.remaining > 0 ? money(r.remaining) : "Berildi"}</td>
                <td className="px-4 py-2.5 text-right">
                  {data?.canPay && r.remaining > 0 && <button type="button" className={secondaryButton} onClick={() => setPaying(r)}><HandCoins size={15} />Beriş</button>}
                </td>
              </tr>
            ))}
            {items.length === 0 && <tr><td colSpan={10} className="px-4 py-10 text-center text-gray-500">Bu oy uçun hisob yöq.</td></tr>}
          </tbody>
        </table>
      </div>

      {data && data.payouts.length > 0 && (
        <section className="mt-6">
          <h2 className="mb-2 text-base font-bold text-gray-900">Berilganlar tarixi</h2>
          <ul className="divide-y divide-gray-100 rounded-2xl border border-gray-200 bg-white">
            {data.payouts.map((p) => (
              <li key={p.id} className={`flex flex-wrap items-center gap-3 px-4 py-2.5 text-sm ${p.cancelledAt ? "opacity-60" : ""}`}>
                <b className={`w-36 tabular-nums text-gray-900 ${p.cancelledAt ? "line-through" : ""}`}>{money(p.amount)}</b>
                <span className="min-w-0 flex-1 text-gray-600">
                  {p.fullName} · {KIND[p.kind]} · {p.method === "cash" ? "naqd" : "karta"} · berdi: {p.paidByName} · {new Date(p.createdAt).toLocaleString("ru-RU", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}{p.note ? ` · «${p.note}»` : ""}
                  {p.cancelledAt && <span className="block text-xs text-red-600">Bekor qilindi: {p.cancelledByName} · «{p.cancelReason}»</span>}
                </span>
                {!p.cancelledAt && admin && <button type="button" className="text-sm font-semibold text-gray-500 hover:text-red-600" onClick={() => setCancelling(p)}>Bekor qiliş</button>}
                {p.cancelledAt && <Badge className="bg-red-50 text-red-700">Bekor</Badge>}
              </li>
            ))}
          </ul>
        </section>
      )}
      {paying && <PayDialog row={paying} month={data?.month ?? month} onClose={() => setPaying(null)} onDone={() => { setPaying(null); load(); }} />}
      {projectPay?.project && <ConfirmDialog title="2+6 ulushini berişni tasdiqlaysizmi?" description="Davlat loyihasi ulushi oddiy oylikdan alohida yoziladi."
        rows={[["Öqituvçi", projectPay.fullName], ["Oy", data?.month ?? month], ["Summa", money(projectPay.project.now)]]}
        confirmLabel="Tasdiqlayman, berdim" busy={projectBusy} error={projectError} onBack={() => setProjectPay(null)} onClose={() => setProjectPay(null)}
        onConfirm={() => {
          setProjectBusy(true); setProjectError("");
          payProjectTeacher(projectPay.userId, data?.month ?? month, projectPay.project!.now)
            .then(() => { setProjectPay(null); load(); })
            .catch((e: Error) => setProjectError(e.message))
            .finally(() => setProjectBusy(false));
        }} />}
      {cancelling && <CancelDialog payout={cancelling} onClose={() => setCancelling(null)} onDone={() => { setCancelling(null); load(); }} />}
    </div>
  );
}

function PayDialog({ row, month, onClose, onDone }: { row: Payslip; month: string; onClose: () => void; onDone: () => void }) {
  const [kind, setKind] = useState<"advance" | "salary">("salary");
  const [amount, setAmount] = useState(String(Math.round(row.remaining)));
  const [method, setMethod] = useState<"cash" | "card">("cash");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState("");
  /** Forma to'lgach tasdiqlash oynasi chiqadi; pul faqat "Tasdiqlayman" bosilganda beriladi. */
  const submit = (event: FormEvent) => { event.preventDefault(); setError(""); setConfirming(true); };
  const save = async () => {
    setBusy(true); setError("");
    try { await createPayout({ userId: row.userId, month, kind, amount: Number(amount), method, note: note.trim() || undefined }); onDone(); }
    catch (e) { setError((e as Error).message); setConfirming(false); } finally { setBusy(false); }
  };
  if (confirming) {
    return (
      <ConfirmDialog title="Pul berişni tasdiqlaysizmi?" description={method === "cash" ? "Naqd bersangiz, summa kassangizdan ayriladi." : "Karta orqali beriladi."}
        rows={[["Xodim", row.fullName], ["Oy", month], ["Turi", kind === "advance" ? "Avans" : "Oylik"], ["Summa", money(Number(amount))], ["Qolgan (bu oy uçun)", money(row.remaining)], ["Usul", method === "cash" ? "Naqd" : "Karta"], ...(note.trim() ? [["Izoh", note.trim()] as [string, string]] : [])]}
        confirmLabel="Tasdiqlayman, berdim" busy={busy} error={error} onBack={() => setConfirming(false)} onConfirm={() => void save()} onClose={onClose} />
    );
  }
  return (
    <Dialog title={`${row.fullName}: pul beriş`} description={`${month} uçun qolgan: ${money(row.remaining)}. Naqd bersangiz, kassangizdan ayriladi.`} onClose={onClose} onSubmit={submit}>
      <div className="grid gap-3">
        <div className="flex gap-2">
          {(["advance", "salary"] as const).map((k) => (
            <button key={k} type="button" onClick={() => setKind(k)} className={`flex-1 rounded-xl border px-3 py-2 text-sm font-semibold ${kind === k ? "border-gray-900 bg-gray-900 text-white" : "border-gray-200 text-gray-700"}`}>{KIND[k]}</button>
          ))}
        </div>
        <label className="text-sm font-semibold text-gray-700">Summa<MoneyInput min={1} value={amount} onChange={(e) => setAmount(e.target.value)} className={`${inputClass} mt-1`} required /></label>
        <div className="flex gap-2">
          {(["cash", "card"] as const).map((m) => (
            <button key={m} type="button" onClick={() => setMethod(m)} className={`flex-1 rounded-xl border px-3 py-2 text-sm font-semibold ${method === m ? "border-green-600 bg-green-50 text-green-800" : "border-gray-200 text-gray-700"}`}>{m === "cash" ? "Naqd (kassadan)" : "Kartaga"}</button>
          ))}
        </div>
        <label className="text-sm font-semibold text-gray-700">Izoh (ixtiyoriy)<input className={`${inputClass} mt-1`} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} /></label>
        <ErrorNote message={error} />
        <div className="flex justify-end gap-2">
          <button type="button" className={secondaryButton} onClick={onClose}>Yopiş</button>
          <button type="submit" className={primaryButton} disabled={busy || !amount}>Berdim</button>
        </div>
      </div>
    </Dialog>
  );
}

function CancelDialog({ payout, onClose, onDone }: { payout: Payout; onClose: () => void; onDone: () => void }) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true); setError("");
    try { await cancelPayout(payout.id, reason.trim()); onDone(); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <Dialog title="Berişni bekor qiliş" description={`${payout.fullName}: ${money(payout.amount)}. Yozuv öçmaydi, «bekor» deb qoladi.`} onClose={onClose} onSubmit={submit}>
      <label className="text-sm font-semibold text-gray-700">Sabab<input className={`${inputClass} mt-1`} minLength={3} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} required placeholder="Masalan: summa xato yozildi" /></label>
      <ErrorNote message={error} />
      <div className="mt-3 flex justify-end gap-2">
        <button type="button" className={secondaryButton} onClick={onClose}>Yopiş</button>
        <button type="submit" className={primaryButton} disabled={busy || reason.trim().length < 3}>Bekor qiliş</button>
      </div>
    </Dialog>
  );
}
