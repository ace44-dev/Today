import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ShieldAlert, Undo2 } from "lucide-react";
import { getKpiReview, revokeKpi, type ReviewEntry, type Reversal } from "../services/ticketsApi";
import { Dialog, EmptyState, inputClass, money, PageHeader, primaryButton, secondaryButton } from "./ui";
import { hasText } from "../lib/alphabetFold";

const ROLE: Record<string, string> = { accountant: "Moliyaçi", manager: "Menejer", teacher: "Öqituvçi", support_teacher: "Support", author: "Savol tuzuvçi", examiner: "Imtihonçi" };
const when = (iso: string) => new Date(iso).toLocaleString("ru-RU", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

/** Keyingi bosqichdagi xodim (yoki superadmin) noto'g'ri ma'lumot uchun berilgan KPI'ni sababi bilan qaytarib oladi. */
export default function KpiReviewPage() {
  const [data, setData] = useState<{ entries: ReviewEntry[]; reversals: Reversal[] } | null>(null);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [target, setTarget] = useState<ReviewEntry | null>(null);
  const [tab, setTab] = useState<"entries" | "reversals">("entries");

  const load = useCallback(async () => {
    try { setData(await getKpiReview()); setError(""); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Yuklab bölmadi."); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const q = query.trim().toLowerCase();
  const entries = (data?.entries ?? []).filter((item) => !q || hasText(`${item.userName} ${item.ruleLabel} ${item.detail ?? ""}`, q));

  return (
    <div className="space-y-5">
      <PageHeader icon={<ShieldAlert className="h-5 w-5" />} title="KPI tekşiruvi"
        description="Oldingi bosqichdagi xodim notöğri ma’lumot kiritgan bölsa (masalan, tölov yoki anketa xato), unga berilgan KPI’ni sababi bilan qaytarib oling. Xodimga xabar boradi, yozuv «Qaytarilganlar»da saqlanadi." />
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => setTab("entries")} className={tab === "entries" ? primaryButton : secondaryButton}>Berilgan KPI (şu va ötgan oy)</button>
        <button type="button" onClick={() => setTab("reversals")} className={tab === "reversals" ? primaryButton : secondaryButton}>Qaytarilganlar{data ? ` (${data.reversals.length})` : ""}</button>
      </div>
      {error && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
      {!data && !error && <p className="text-sm text-gray-500">Yuklanmoqda…</p>}
      {data && tab === "entries" && (
        <>
          <input value={query} onChange={(event) => setQuery(event.target.value)} className={inputClass} placeholder="Xodim yoki KPI turi böyiça qidiriş" />
          {entries.length === 0 ? <EmptyState icon={<ShieldAlert className="h-6 w-6" />} title="KPI yozuvi yöq" text="Siz tekşiradigan xodimlarga şu va ötgan oyda KPI yozilmagan." /> : (
            <div className="overflow-x-auto rounded-2xl border border-gray-200 bg-white">
              <table className="w-full min-w-[760px] text-sm">
                <thead><tr className="text-left text-xs text-gray-500"><th className="px-4 py-3">Xodim</th><th className="px-4 py-3">Nima uçun</th><th className="px-4 py-3 text-right">Summa</th><th className="px-4 py-3">Sana</th><th className="px-4 py-3" /></tr></thead>
                <tbody className="divide-y divide-gray-100">
                  {entries.map((item) => (
                    <tr key={item.id}>
                      <td className="px-4 py-2.5"><b className="text-gray-900">{item.userName}</b><small className="block text-gray-500">{ROLE[item.role] ?? item.role}</small></td>
                      <td className="px-4 py-2.5 text-gray-700">{item.ruleLabel}{item.detail && <small className="block text-gray-500">{item.detail}</small>}</td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-right font-semibold text-green-700">+{money(item.amount)}</td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-gray-500">{when(item.at)}</td>
                      <td className="px-4 py-2.5 text-right"><button type="button" onClick={() => setTarget(item)} className={`${secondaryButton} h-9`}><Undo2 className="h-4 w-4" />Ma’lumot notöğri</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
      {data && tab === "reversals" && (
        data.reversals.length === 0 ? <EmptyState icon={<Undo2 className="h-6 w-6" />} title="Qaytarilgan KPI yöq" text="KPI qaytarib olinganda şu yerda sababi bilan saqlanadi." /> : (
          <ul className="space-y-2">
            {data.reversals.map((item) => (
              <li key={item.id} className="rounded-2xl border border-gray-200 bg-white px-4 py-3 text-sm">
                <div className="flex flex-wrap justify-between gap-2"><b className="text-gray-900">{item.userName ?? "Xodim"} · {item.ruleLabel}</b><span className="font-semibold text-red-700">−{money(item.amount)}</span></div>
                {item.detail && <small className="block text-gray-500">{item.detail}</small>}
                <p className="mt-1 text-gray-700">Sabab: {item.reason}</p>
                <small className="text-gray-500">{item.reversedByName ?? ""} · {when(item.at)}</small>
              </li>
            ))}
          </ul>
        )
      )}
      {target && <RevokeDialog entry={target} onClose={() => setTarget(null)} onDone={() => { setTarget(null); void load(); }} />}
    </div>
  );
}

function RevokeDialog({ entry, onClose, onDone }: { entry: ReviewEntry; onClose: () => void; onDone: () => void }) {
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true); setError("");
    try { await revokeKpi(entry.id, reason); onDone(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Qaytarib bölmadi."); setSaving(false); }
  }
  return (
    <Dialog title="KPI’ni qaytarib oliş" description={`${entry.userName}: «${entry.ruleLabel}» uçun ${money(entry.amount)}. Xodimga sabab bilan xabar boradi.`} onClose={onClose} onSubmit={submit}>
      <label className="text-sm font-semibold text-gray-700">Nima notöğri
        <textarea value={reason} onChange={(event) => setReason(event.target.value)} required minLength={5} maxLength={500} rows={3} className={`${inputClass} mt-1 h-auto py-2`}
          placeholder="Masalan: tölov ikki marta kiritilgan, öquvçi telefoni xato" />
      </label>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <button type="submit" disabled={saving} className={`${primaryButton} w-full`}>Qaytarib oliş</button>
    </Dialog>
  );
}
