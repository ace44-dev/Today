import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Check, Copy, Link2, Plus } from "lucide-react";
import { CHANNEL_LABEL, campaignLink, createCampaign, getCampaigns, setCampaignActive, type Campaign, type CampaignChannel } from "../services/salesApi";
import { Dialog, EmptyState, inputClass, PageHeader, primaryButton, secondaryButton } from "../admin/ui";

/** Reklama havolalari: Instagram va boshqa e'lonlar uchun alohida havola, har biridan nechta lead va o'quvchi kelgani ko'rinadi. */
export default function CampaignsPage() {
  const [items, setItems] = useState<Campaign[] | null>(null);
  const [error, setError] = useState("");
  const [creating, setCreating] = useState(false);
  const [copied, setCopied] = useState<number | null>(null);

  const load = useCallback(() => { getCampaigns().then(setItems).catch((err: Error) => setError(err.message)); }, []);
  useEffect(() => { load(); }, [load]);

  async function copy(item: Campaign) {
    try { await navigator.clipboard.writeText(campaignLink(item.slug)); setCopied(item.id); window.setTimeout(() => setCopied(null), 1500); }
    catch { setError("Nusxa olinmadi. Havolani qölda belgilab oling."); }
  }

  return (
    <div className="space-y-5">
      <PageHeader icon={<Link2 className="h-5 w-5" />} title="Reklama havolalari"
        description="Har e’lon uçun alohida havola yarating va uni Instagram yoki Telegram postiga qöying. Odam havolani oçib formani töldirsa, lead şu yerda qaysi e’londan kelgani bilan tuşadi."
        actions={<button type="button" className={primaryButton} onClick={() => setCreating(true)}><Plus size={16} /> Yangi havola</button>} />
      {error && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
      {!items && !error && <p className="text-sm text-gray-500">Yuklanmoqda…</p>}
      {items && items.length === 0 && <EmptyState icon={<Link2 className="h-6 w-6" />} title="Havola yöq" text="Birinçi e’lon uçun havola yarating." />}
      {items && items.length > 0 && (
        <div className="overflow-x-auto rounded-2xl border border-gray-200 bg-white">
          <table className="w-full min-w-[860px] text-sm">
            <thead><tr className="text-left text-xs text-gray-500">
              <th className="px-4 py-3">E’lon</th><th className="px-4 py-3">Qayerda</th><th className="px-4 py-3">Havola</th>
              <th className="px-4 py-3 text-right">Lead</th><th className="px-4 py-3 text-right">Röyxatdan ötdi</th><th className="px-4 py-3 text-right">Tölov qildi</th><th className="px-4 py-3">Holat</th>
            </tr></thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id} className={`border-t border-gray-100 ${item.isActive ? "" : "text-gray-400"}`}>
                  <td className="px-4 py-3"><div className="font-semibold">{item.name}</div>{item.course && <div className="text-xs text-gray-500">Kurs: {item.course}</div>}</td>
                  <td className="px-4 py-3">{CHANNEL_LABEL[item.channel]}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <code className="rounded bg-gray-50 px-2 py-1 text-xs">{campaignLink(item.slug)}</code>
                      <button type="button" className={secondaryButton} onClick={() => copy(item)} aria-label="Havolani nusxalaş">{copied === item.id ? <Check size={15} /> : <Copy size={15} />}{copied === item.id ? "Nusxalandi" : "Nusxalaş"}</button>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right font-semibold">{item.leads}</td>
                  <td className="px-4 py-3 text-right font-semibold">{item.enrolled}{item.leads ? <span className="ml-1 text-xs font-normal text-gray-500">({Math.round((item.enrolled / item.leads) * 100)} %)</span> : null}</td>
                  <td className="px-4 py-3 text-right font-semibold text-emerald-700">{item.paid}{item.leads ? <span className="ml-1 text-xs font-normal text-gray-500">({Math.round((item.paid / item.leads) * 100)} %)</span> : null}</td>
                  <td className="px-4 py-3">
                    <button type="button" className={secondaryButton} onClick={() => setCampaignActive(item.id, !item.isActive).then(load).catch((err: Error) => setError(err.message))}>
                      {item.isActive ? "Öçiriş" : "Yoqiş"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {creating && <CreateDialog onClose={() => setCreating(false)} onSaved={() => { setCreating(false); load(); }} />}
    </div>
  );
}

function CreateDialog({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState("");
  const [channel, setChannel] = useState<CampaignChannel>("instagram");
  const [course, setCourse] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true); setError("");
    try { await createCampaign({ name, channel, course: course || undefined }); onSaved(); }
    catch (err) { setError(err instanceof Error ? err.message : "Saqlanmadi."); } finally { setSaving(false); }
  }
  return (
    <Dialog title="Yangi reklama havolasi" description="Havola avtomatik yaratiladi. Öçirilgan havola bilan forma ham işlaydi, lekin lead «Sayt» deb tuşadi." onClose={onClose} onSubmit={submit}>
      <label className="block text-sm font-semibold text-gray-700">E’lon nomi
        <input required minLength={2} maxLength={120} value={name} onChange={(e) => setName(e.target.value)} className={`${inputClass} mt-1`} placeholder="Masalan: Instagram, yozgi IELTS kursi" />
      </label>
      <label className="block text-sm font-semibold text-gray-700">Qayerga qöyiladi
        <select value={channel} onChange={(e) => setChannel(e.target.value as CampaignChannel)} className={`${inputClass} mt-1`}>
          {(Object.keys(CHANNEL_LABEL) as CampaignChannel[]).map((key) => <option key={key} value={key}>{CHANNEL_LABEL[key]}</option>)}
        </select>
      </label>
      <label className="block text-sm font-semibold text-gray-700">Kurs (ixtiyoriy, formada oldindan tanlanadi)
        <input maxLength={150} value={course} onChange={(e) => setCourse(e.target.value)} className={`${inputClass} mt-1`} placeholder="Masalan: Ingliz tili" />
      </label>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <button type="submit" disabled={saving} className={`${primaryButton} w-full`}>Havola yaratiş</button>
    </Dialog>
  );
}
