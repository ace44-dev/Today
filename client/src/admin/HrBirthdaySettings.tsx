import { useEffect, useState, type FormEvent } from "react";
import { getBirthdaySettings, getBirthdaysSent, runBirthdays, saveBirthdaySettings, type BirthdaySent, type BirthdaySettings } from "../services/hrApi";
import { ErrorNote } from "./studentUi";
import { inputClass, primaryButton, secondaryButton } from "./ui";

const CHANNEL: Record<string, string> = { telegram: "Telegram", app: "Tizim", sms: "SMS" };

/** HR sozlamalari: xodimlarga tug'ilgan kun tabrigi (avtomatik, kuniga bir marta, belgilangan soatda). */
export default function HrBirthdaySettings() {
  const [form, setForm] = useState<BirthdaySettings | null>(null);
  const [sent, setSent] = useState<BirthdaySent[]>([]);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    Promise.all([getBirthdaySettings(), getBirthdaysSent()])
      .then(([s, list]) => { setForm(s); setSent(list); })
      .catch((cause) => setError(cause instanceof Error ? cause.message : "Yuklanmadi."));
  }, []);

  if (!form) return <><ErrorNote message={error} />{!error && <p className="py-8 text-center text-sm text-gray-400">Yuklanmoqda…</p>}</>;
  const set = (patch: Partial<BirthdaySettings>) => { setForm({ ...form, ...patch }); setNote(""); };
  const preview = form.template.replace(/\{ism\}/g, "Aziza Karimova").replace(/\{yosh\}/g, "28");

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!form) return;
    setBusy(true); setError("");
    try { setForm(await saveBirthdaySettings(form)); setNote("Saqlandi"); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Saqlanmadi."); }
    finally { setBusy(false); }
  }

  async function sendNow() {
    setBusy(true); setError("");
    try {
      const { sent: count } = await runBirthdays();
      setNote(count ? `${count} ta xodimga tabrik yuborildi` : "Bugun tabriklanadigan xodim yöq (yoki allaqaçon yuborilgan)");
      setSent(await getBirthdaysSent());
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Yuborilmadi."); }
    finally { setBusy(false); }
  }

  return (
    <div className="space-y-4">
      <form onSubmit={submit} className="space-y-4 rounded-2xl border border-gray-200 bg-white p-5">
        <ErrorNote message={error} />
        <label className="flex items-center gap-2 text-sm font-semibold text-gray-800">
          <input type="checkbox" className="accent-green-600" checked={form.enabled} onChange={(e) => set({ enabled: e.target.checked })} />
          Tug‘ilgan kunda xodimga avtomatik tabrik yuboriş
        </label>
        <label className="block text-sm font-semibold text-gray-700">Tabrik matni
          <textarea className={`${inputClass} mt-1 h-auto py-2`} rows={4} maxLength={1000} value={form.template} onChange={(e) => set({ template: e.target.value })} />
          <small className="font-normal text-gray-500"><b>{"{ism}"}</b> xodim ismi bilan, <b>{"{yosh}"}</b> necha yoşga to‘lgani bilan almaşadi.</small>
        </label>
        <div className="rounded-xl bg-gray-50 px-4 py-3 text-sm text-gray-700"><span className="text-xs text-gray-500">Xodim şunday oladi:</span><br />{preview}</div>
        <div className="flex flex-wrap items-end gap-4">
          <label className="text-sm font-semibold text-gray-700">Yuboriş soati
            <select className={`${inputClass} mt-1 w-32`} value={form.sendHour} onChange={(e) => set({ sendHour: Number(e.target.value) })}>
              {Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{String(h).padStart(2, "0")}:00</option>)}
            </select>
          </label>
          <label className="flex items-center gap-2 pb-2 text-sm text-gray-700">
            <input type="checkbox" className="accent-green-600" checked={form.notifyHr} onChange={(e) => set({ notifyHr: e.target.checked })} />
            HR va filial menejeriga ham eslatma
          </label>
        </div>
        <p className="text-xs text-gray-500">Xabar HR boti (Telegram) va tizim bildirişnomasi orqali boradi; SMS xizmati ulangan bölsa SMS ham. Har xodimga yiliga bir marta.</p>
        <div className="flex flex-wrap items-center gap-2">
          <button type="submit" disabled={busy} className={primaryButton}>Saqlaş</button>
          <button type="button" disabled={busy || !form.enabled} onClick={() => void sendNow()} className={secondaryButton}>Bugungilarga hozir yuboriş</button>
          {note && <span className="text-sm text-green-700">{note}</span>}
        </div>
      </form>
      <section className="rounded-2xl border border-gray-200 bg-white p-5">
        <h3 className="mb-2 text-sm font-semibold text-gray-800">Bu yil tabriklanganlar <span className="font-normal text-gray-400">{sent.length}</span></h3>
        {sent.length === 0 ? <p className="text-sm text-gray-500">Hali hech kim tabriklanmagan.</p> : (
          <ul className="divide-y divide-gray-100 text-sm">
            {sent.map((row) => (
              <li key={row.employeeId} className="flex flex-wrap justify-between gap-2 py-2">
                <b className="text-gray-900">{row.fullName}</b>
                <span className="text-gray-500">{new Date(row.sentAt).toLocaleString("ru-RU", { dateStyle: "short", timeStyle: "short" })} · {row.channels.map((c) => CHANNEL[c] ?? c).join(", ") || "—"}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
