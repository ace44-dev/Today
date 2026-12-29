import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Handshake } from "lucide-react";
import { getPartnerRewards, payPartnerReward, PARTNER_KIND_LABEL, type PartnerRewardRow } from "../services/salesApi";
import { ErrorNote } from "../admin/studentUi";
import { Dialog, money, primaryButton, secondaryButton } from "../admin/ui";
import { getUserRole } from "../services/auth";

const date = (iso: string) => new Date(iso).toLocaleDateString("ru-RU");

/** Hamkorlarga mukofot: taklif qilgan odami birinchi oyni to'laganda yoziladi. Pulni faqat bosh moliyachi (yoki Yoshulli) beradi. */
export default function PartnerRewardsSection() {
  const [rows, setRows] = useState<PartnerRewardRow[] | null>(null);
  const [all, setAll] = useState(false);
  const [error, setError] = useState("");
  const [paying, setPaying] = useState<PartnerRewardRow | null>(null);
  const role = getUserRole();
  const canPay = role === "superadmin" || role === "chief_accountant";
  const load = useCallback(() => {
    getPartnerRewards(!all).then((list) => { setRows(list); setError(""); }).catch((e: Error) => setError(e.message));
  }, [all]);
  useEffect(load, [load]);

  const unpaid = (rows ?? []).filter((row) => !row.paidAt).reduce((sum, row) => sum + row.amount, 0);
  return (
    <section className="mt-6 rounded-2xl border border-gray-200 bg-white p-4">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="flex flex-1 items-center gap-2 text-base font-bold text-gray-900"><Handshake size={18} className="text-green-700" /> Hamkorlarga mukofot</h2>
        {unpaid > 0 && <span className="text-sm text-gray-600">Berilmagan: <b className="text-gray-900">{money(unpaid)}</b></span>}
        <button type="button" className={secondaryButton} onClick={() => setAll((v) => !v)}>{all ? "Faqat berilmaganlar" : "Hammasi (tarix bilan)"}</button>
      </div>
      {!canPay && <p className="mt-2 text-sm text-gray-500">Mukofotni bosh moliyaçi beradi. Siz ro‘yxatni köra olasiz.</p>}
      <ErrorNote message={error} />
      {rows && rows.length === 0 && <p className="mt-3 text-sm text-gray-500">{all ? "Hali mukofot yozilmagan." : "Berilmagan mukofot yöq."}</p>}
      {rows && rows.length > 0 && (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="text-left text-xs text-gray-500">
              <tr><th className="py-2 pr-3">Hamkor</th><th className="py-2 pr-3">Kimni taklif qildi</th><th className="py-2 pr-3 text-right">Summa</th><th className="py-2 pr-3">Holat</th><th className="py-2" /></tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className="border-t border-gray-100">
                  <td className="py-2.5 pr-3">
                    <div className="font-semibold text-gray-900">{row.partnerName}</div>
                    <div className="text-xs text-gray-500">{PARTNER_KIND_LABEL[row.partnerKind]}{row.partnerPhone ? ` · ${row.partnerPhone}` : ""}</div>
                    {row.payoutMethod && <div className="mt-1 text-xs font-semibold text-amber-700">{payoutText(row)}</div>}
                  </td>
                  <td className="py-2.5 pr-3 text-gray-700">{row.leadName}<div className="text-xs text-gray-500">{date(row.createdAt)}</div></td>
                  <td className="py-2.5 pr-3 text-right font-semibold tabular-nums">{money(row.amount)}</td>
                  <td className="py-2.5 pr-3 text-xs text-gray-600">
                    {row.paidAt ? <>Berildi {date(row.paidAt)} · {row.method === "card" ? "kartaga" : "naqd"}{row.paidByName ? ` · ${row.paidByName}` : ""}</> : <span className="font-semibold text-amber-700">Berilmagan</span>}
                  </td>
                  <td className="py-2.5 text-right">{!row.paidAt && canPay && <button type="button" className={primaryButton} onClick={() => setPaying(row)}>Töladim</button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {paying && <PayRewardDialog row={paying} onClose={() => setPaying(null)} onDone={() => { setPaying(null); load(); }} />}
    </section>
  );
}

/** Hamkor botda so'ragan usul: karta raqami to'liq ko'rinadi, kassir shunga o'tkazadi. */
function payoutText(row: PartnerRewardRow): string {
  if (row.payoutMethod === "card" && row.payoutCard) return `Botda kartaga söradi: ${row.payoutCard.replace(/(\d{4})(?=\d)/g, "$1 ")}`;
  return "Botda naqd söradi";
}

function PayRewardDialog({ row, onClose, onDone }: { row: PartnerRewardRow; onClose: () => void; onDone: () => void }) {
  const [method, setMethod] = useState<"cash" | "card">(row.payoutMethod ?? "cash");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true); setError("");
    try { await payPartnerReward(row.id, method); onDone(); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }
  return (
    <Dialog title="Hamkorga mukofot beriş" description={`${row.partnerName}: ${money(row.amount)} (${row.leadName} uçun). Berilgani yozib qöyiladi.`} onClose={onClose} onSubmit={submit}>
      {row.payoutMethod && <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-800">{payoutText(row)}</p>}
      <fieldset className="flex gap-2 text-sm">
        <legend className="mb-1 font-semibold text-gray-700">Qanday berdingiz</legend>
        {([["cash", "Naqd"], ["card", "Kartaga"]] as const).map(([value, label]) => (
          <label key={value} className={`flex-1 cursor-pointer rounded-xl border px-3 py-2 text-center font-semibold ${method === value ? "border-green-600 bg-green-50 text-green-800" : "border-gray-200 text-gray-700"}`}>
            <input type="radio" name="method" value={value} checked={method === value} onChange={() => setMethod(value)} className="sr-only" />{label}
          </label>
        ))}
      </fieldset>
      <ErrorNote message={error} />
      <div className="mt-4 flex justify-end gap-2">
        <button type="button" className={secondaryButton} onClick={onClose}>Yopiş</button>
        <button type="submit" className={primaryButton} disabled={busy}>Töladim, {money(row.amount)}</button>
      </div>
    </Dialog>
  );
}
