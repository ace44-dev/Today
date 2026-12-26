import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Check, Handshake, Phone } from "lucide-react";
import MoneyInput from "../components/MoneyInput";
import {
  getPartners, getSalesSettings, patchPartner, saveSalesSettings, PARTNER_KIND_LABEL, type Partner, type SalesSettings,
} from "../services/salesApi";
import { Dialog, EmptyState, inputClass, money, primaryButton, secondaryButton } from "../admin/ui";

const date = (iso: string) => new Date(iso).toLocaleDateString("ru-RU");

/** "Yangi hamkorlar": saytdagi anketadan kelgan tizimdan tashqari odamlar. Sotuvchi qo'ng'iroq qilib tanishadi. */
export function NewPartners() {
  const [items, setItems] = useState<Partner[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<number | null>(null);
  const load = useCallback(() => {
    getPartners("outside").then((list) => { setItems(list); setError(""); }).catch((e: Error) => setError(e.message));
  }, []);
  useEffect(load, [load]);

  async function contacted(partner: Partner) {
    setBusy(partner.id);
    try { await patchPartner(partner.id, { status: "contacted" }); load(); }
    catch (e) { setError(e instanceof Error ? e.message : "Saqlanmadi."); }
    finally { setBusy(null); }
  }

  if (error) return <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>;
  if (!items) return <p className="text-sm text-gray-500">Yuklanmoqda…</p>;
  if (items.length === 0) {
    return <EmptyState icon={<Handshake className="h-6 w-6" />} title="Hali hamkor yöq" text="Saytdagi «Bizlar bilan hamkorlik» anketasini töldirgan odamlar şu yerda çiqadi." />;
  }
  return (
    <div className="overflow-x-auto rounded-2xl border border-gray-200 bg-white">
      <table className="w-full min-w-[860px] text-sm">
        <thead>
          <tr className="text-left text-xs text-gray-500">
            <th className="px-4 py-3">Hamkor</th><th className="px-4 py-3">Telefon</th><th className="px-4 py-3">Özi haqida</th>
            <th className="px-4 py-3">Taklif qilganlari</th><th className="px-4 py-3">Hamyon</th><th className="px-4 py-3" />
          </tr>
        </thead>
        <tbody>
          {items.map((partner) => (
            <tr key={partner.id} className={`border-t border-gray-100 align-top ${partner.status === "new" ? "bg-sky-50/40" : ""}`}>
              <td className="px-4 py-3">
                <div className="font-semibold text-gray-900">{partner.fullName}</div>
                <div className="text-xs text-gray-500">{date(partner.createdAt)} · {PARTNER_KIND_LABEL[partner.kind]}</div>
              </td>
              <td className="px-4 py-3 whitespace-nowrap">
                {partner.phone ? <a href={`tel:${partner.phone.replace(/[^\d+]/g, "")}`} className="inline-flex items-center gap-1 font-semibold text-green-700 hover:underline"><Phone size={14} />{partner.phone}</a> : "—"}
              </td>
              <td className="max-w-xs px-4 py-3 text-gray-600">{partner.about ?? "—"}</td>
              <td className="px-4 py-3 text-gray-700">{partner.leads} ta ariza<div className="text-xs text-emerald-700">{partner.enrolled} ta öquvçi böldi</div></td>
              <td className="px-4 py-3 text-gray-700">{money(partner.unpaid)}<div className="text-xs text-gray-500">Jami: {money(partner.earned)}</div></td>
              <td className="px-4 py-3 text-right">
                {partner.status === "new"
                  ? <button type="button" disabled={busy === partner.id} onClick={() => contacted(partner)} className={primaryButton}><Check size={16} /> Tanişdim</button>
                  : <span className="text-xs font-semibold text-gray-500">Tanişilgan</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const RULE_LABEL = { sales_enrolled: "Oddiy lid öquvçi bölsa (sotuvçiga)", sales_enrolled_partner: "Hamkor lidi öquvçi bölsa (sotuvçiga)" } as const;

/** Sotuv sozlamalari: faqat Yoshulli. Summalar 0 bo'lsa o'chiq. */
export function SalesSettingsDialog({ onClose }: { onClose: () => void }) {
  const [form, setForm] = useState<SalesSettings | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  useEffect(() => { getSalesSettings().then(setForm).catch((e: Error) => setError(e.message)); }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!form) return;
    setSaving(true);
    setError("");
    try { await saveSalesSettings(form); onClose(); }
    catch (e) { setError(e instanceof Error ? e.message : "Saqlanmadi."); }
    finally { setSaving(false); }
  }

  const setRule = (key: SalesSettings["rules"][number]["key"], patch: Partial<{ amount: number; active: boolean }>) =>
    setForm((f) => (f ? { ...f, rules: f.rules.map((rule) => (rule.key === key ? { ...rule, ...patch } : rule)) } : f));

  return (
    <Dialog title="Sotuv sozlamalari" description="Summa 0 bölsa, şu qoida işlamaydi." onClose={onClose} onSubmit={submit}>
      {!form && !error && <p className="text-sm text-gray-500">Yuklanmoqda…</p>}
      {error && <p className="mb-3 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      {form && (
        <div className="space-y-4 text-sm">
          <label className="block font-semibold text-gray-700">Qöng‘iroq qilinmasa, necha daqiqadan keyin «Gaplaşilmadi» bölsin
            <input type="number" min={5} max={1440} required value={form.missedGraceMin} onChange={(e) => setForm({ ...form, missedGraceMin: Number(e.target.value) })} className={`${inputClass} mt-1`} />
          </label>
          <label className="block font-semibold text-gray-700">Ötkazib yuborilgan qöng‘iroq uçun sotuvçiga jarima
            <MoneyInput value={form.missedFine} onChange={(e) => setForm({ ...form, missedFine: Number(e.target.value || 0) })} className={`${inputClass} mt-1`} />
          </label>
          <label className="block font-semibold text-gray-700">Hamkorga mukofot (taklif qilgani birinçi oyni tölasa)
            <MoneyInput value={form.partnerReward} onChange={(e) => setForm({ ...form, partnerReward: Number(e.target.value || 0) })} className={`${inputClass} mt-1`} />
          </label>
          {form.rules.map((rule) => (
            <div key={rule.key} className="rounded-xl border border-gray-200 p-3">
              <div className="font-semibold text-gray-700">KPI: {RULE_LABEL[rule.key]}</div>
              <div className="mt-2 flex flex-wrap items-start gap-3">
                <MoneyInput value={rule.amount} onChange={(e) => setRule(rule.key, { amount: Number(e.target.value || 0) })} wrapperClassName="flex-1 min-w-[180px]" className={inputClass} />
                <label className="mt-2.5 inline-flex items-center gap-2 text-gray-700">
                  <input type="checkbox" checked={rule.active} onChange={(e) => setRule(rule.key, { active: e.target.checked })} /> Yoqilgan
                </label>
              </div>
            </div>
          ))}
          <div className="flex gap-2">
            <button type="submit" disabled={saving} className={`${primaryButton} flex-1`}>Saqlaş</button>
            <button type="button" onClick={onClose} className={secondaryButton}>Bekor qiliş</button>
          </div>
        </div>
      )}
    </Dialog>
  );
}
