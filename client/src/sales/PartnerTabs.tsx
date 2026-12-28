import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Check, Handshake, Pencil, Phone } from "lucide-react";
import MoneyInput from "../components/MoneyInput";
import {
  getPartners, getSalesSettings, patchPartner, saveSalesSettings, PARTNER_KIND_LABEL, type Partner, type PartnerKind, type SalesSettings,
} from "../services/salesApi";
import { Dialog, EmptyState, inputClass, money, primaryButton, secondaryButton } from "../admin/ui";

const date = (iso: string) => new Date(iso).toLocaleDateString("ru-RU");

type KindFilter = "all" | PartnerKind;
const KIND_FILTERS: [KindFilter, string][] = [["all", "Hammasi"], ["outside", "Tizimdan taşqari"], ["student", "Öquvçilar"], ["staff", "Xodimlar"]];

/**
 * Hamkorlar: saytdagi anketa yoki Telegram bot orqali kelganlar (tizimdan tashqari), o'quvchi va xodim hamkorlar.
 * Sotuvchi yangilari bilan tanishadi; Yoshulli har hamkorga alohida mukofot summasini qo'ya oladi.
 */
export function NewPartners({ isSuper }: { isSuper: boolean }) {
  const [items, setItems] = useState<Partner[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<number | null>(null);
  const [kind, setKind] = useState<KindFilter>("all");
  const [globalReward, setGlobalReward] = useState<number | null>(null);
  const [editing, setEditing] = useState<Partner | null>(null);
  const load = useCallback(() => {
    getPartners(kind === "all" ? undefined : kind).then((list) => { setItems(list); setError(""); }).catch((e: Error) => setError(e.message));
  }, [kind]);
  useEffect(load, [load]);
  useEffect(() => { getSalesSettings().then((s) => setGlobalReward(s.partnerReward)).catch(() => setGlobalReward(null)); }, []);

  async function contacted(partner: Partner) {
    setBusy(partner.id);
    try { await patchPartner(partner.id, { status: "contacted" }); load(); }
    catch (e) { setError(e instanceof Error ? e.message : "Saqlanmadi."); }
    finally { setBusy(null); }
  }

  const filters = (
    <div className="mb-3 flex flex-wrap gap-1" role="group" aria-label="Hamkor turi">
      {KIND_FILTERS.map(([key, label]) => (
        <button key={key} type="button" aria-pressed={kind === key} onClick={() => setKind(key)}
          className={`rounded-full px-3 py-1.5 text-xs font-semibold ${kind === key ? "bg-gray-900 text-white" : "bg-white text-gray-600 ring-1 ring-gray-200 hover:bg-gray-50"}`}>{label}</button>
      ))}
    </div>
  );
  if (error) return <>{filters}<p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p></>;
  if (!items) return <>{filters}<p className="text-sm text-gray-500">Yuklanmoqda…</p></>;
  if (items.length === 0) {
    return <>{filters}<EmptyState icon={<Handshake className="h-6 w-6" />} title="Hali hamkor yöq" text="Saytdagi «Bizlar bilan hamkorlik» anketasini töldirgan yoki @todayhamkorbot orqali röyxatdan ötgan odamlar şu yerda çiqadi." /></>;
  }
  return (
    <>
    {filters}
    <div className="overflow-x-auto rounded-2xl border border-gray-200 bg-white">
      <table className="w-full min-w-[960px] text-sm">
        <thead>
          <tr className="text-left text-xs text-gray-500">
            <th className="px-4 py-3">Hamkor</th><th className="px-4 py-3">Telefon</th><th className="px-4 py-3">Anketa</th>
            <th className="px-4 py-3">Taklif qilganlari</th><th className="px-4 py-3">Hamyon</th><th className="px-4 py-3">Bir öquvçi uçun</th><th className="px-4 py-3" />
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
              <td className="max-w-xs px-4 py-3 text-gray-600">
                {partner.profession || partner.workplace
                  ? <>
                    <div className="text-gray-800">{[partner.profession, partner.workplace].filter(Boolean).join(", ")}</div>
                    <div className="text-xs text-gray-500">{[partner.address, partner.birthYear && `${partner.birthYear}-yil`].filter(Boolean).join(", ")}</div>
                  </>
                  : partner.about ?? <span className="text-gray-400">Töldirilmagan</span>}
              </td>
              <td className="px-4 py-3 text-gray-700">{partner.leads} ta ariza<div className="text-xs text-emerald-700">{partner.enrolled} ta öquvçi böldi</div></td>
              <td className="px-4 py-3 text-gray-700">{money(partner.unpaid)}<div className="text-xs text-gray-500">Jami: {money(partner.earned)}</div></td>
              <td className="px-4 py-3 whitespace-nowrap text-gray-700">
                {partner.rewardAmount !== null
                  ? <><b>{money(partner.rewardAmount)}</b><div className="text-xs text-amber-700">Alohida summa</div></>
                  : <>{globalReward !== null ? money(globalReward) : "—"}<div className="text-xs text-gray-500">Umumiy summa</div></>}
                {isSuper && <button type="button" onClick={() => setEditing(partner)} className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-green-700 hover:underline"><Pencil size={12} /> Özgartiriş</button>}
              </td>
              <td className="px-4 py-3 text-right">
                {partner.kind !== "outside" ? null : partner.status === "new"
                  ? <button type="button" disabled={busy === partner.id} onClick={() => contacted(partner)} className={primaryButton}><Check size={16} /> Tanişdim</button>
                  : <span className="text-xs font-semibold text-gray-500">Tanişilgan</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
    {editing && <PartnerRewardDialog partner={editing} globalReward={globalReward} onClose={(saved) => { setEditing(null); if (saved) load(); }} />}
    </>
  );
}

/** Faqat Yoshulli: hamkorga alohida mukofot yoki umumiy summaga qaytarish. */
function PartnerRewardDialog({ partner, globalReward, onClose }: { partner: Partner; globalReward: number | null; onClose: (saved: boolean) => void }) {
  const [amount, setAmount] = useState(partner.rewardAmount ?? globalReward ?? 0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  async function save(rewardAmount: number | null) {
    setSaving(true);
    setError("");
    try { await patchPartner(partner.id, { rewardAmount }); onClose(true); }
    catch (e) { setError(e instanceof Error ? e.message : "Saqlanmadi."); }
    finally { setSaving(false); }
  }
  return (
    <Dialog title="Hamkor mukofoti" description={`${partner.fullName}: taklif qilgan öquvçisi birinçi oyni tölaganda yoziladigan summa.`}
      onClose={() => onClose(false)} onSubmit={(event: FormEvent) => { event.preventDefault(); void save(amount); }}>
      <div className="space-y-4 text-sm">
        {error && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        <label className="block font-semibold text-gray-700">Bir öquvçi uçun
          <MoneyInput value={amount} onChange={(e) => setAmount(Number(e.target.value || 0))} className={`${inputClass} mt-1`} />
        </label>
        <p className="text-xs text-gray-500">Umumiy summa: {globalReward !== null ? money(globalReward) : "—"}. Uni Sotuv sozlamalarida özgartirasiz.</p>
        <div className="flex flex-wrap gap-2">
          <button type="submit" disabled={saving} className={`${primaryButton} flex-1`}>Saqlaş</button>
          {partner.rewardAmount !== null && <button type="button" disabled={saving} onClick={() => void save(null)} className={secondaryButton}>Umumiy summaga qaytariş</button>}
          <button type="button" onClick={() => onClose(false)} className={secondaryButton}>Bekor qiliş</button>
        </div>
      </div>
    </Dialog>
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
