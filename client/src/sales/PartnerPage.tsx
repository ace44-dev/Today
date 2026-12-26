import { useState, type FormEvent } from "react";
import { Check, Copy, GraduationCap, Handshake, Phone, UserRound } from "lucide-react";
import PhoneInput from "../components/PhoneInput";
import { partnerLink, signupPartner } from "../services/salesApi";

function normalizePhone(raw: string) {
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 9) return `+998${digits}`;
  if (digits.length === 12 && digits.startsWith("998")) return `+${digits}`;
  return null;
}

const inputClass = "w-full rounded-2xl border border-line bg-white py-3.5 pl-11 pr-4 text-[15px] text-ink outline-none transition focus:border-forest focus:ring-4 focus:ring-forest/10";
const labelClass = "mb-1.5 block text-sm font-semibold text-ink/80";

/** "Bizlar bilan hamkorlik": tizimda hisobi yo'q odam anketa to'ldiradi va o'z havolasini oladi. */
export default function PartnerPage() {
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [about, setAbout] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<{ slug: string; existing: boolean } | null>(null);
  const [copied, setCopied] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const normalized = normalizePhone(phone);
    if (!normalized) { setError("Telefon raqamini töğri kiriting, masalan: +998 90 123 45 67"); return; }
    setBusy(true);
    setError("");
    try { setResult(await signupPartner({ fullName: fullName.trim(), phone: normalized, about: about.trim() || undefined })); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Anketa yuborilmadi. Qayta urinib köring."); }
    finally { setBusy(false); }
  }

  async function copy(link: string) {
    try { await navigator.clipboard.writeText(link); } catch { window.prompt("Havolani nusxalang", link); return; }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  }

  return (
    <main className="min-h-screen bg-paper px-4 py-10 text-ink">
      <div className="mx-auto max-w-xl">
        <a href="/" className="inline-flex items-center gap-2 font-display text-lg font-bold text-forest"><GraduationCap size={24} /> Today Ta’lim</a>
        <h1 className="mt-6 font-display text-3xl font-bold leading-tight">Bizlar bilan hamkorlik</h1>
        <p className="mt-3 text-[15px] leading-7 text-ink/70">
          Tanişlaringiz, qöşnilaringiz yoki mijozlaringiz orasida farzandini öqitmoqçi bölganlar bormi? Ularni Today Ta’limga taklif qiling.
          Siz taklif qilgan odam kursga yozilib birinçi oyni tölasa, markaz sizga mukofot töleydi.
        </p>
        <ol className="mt-5 space-y-2 text-sm leading-6 text-ink/70">
          <li><b className="text-ink">Anketani töldiring.</b> Sotuv bölimi sizga qöng‘iroq qilib tanişadi.</li>
          <li><b className="text-ink">Şaxsiy havolangizni ulaşing.</b> Havola orqali kelgan ariza sizning nomingizga yoziladi.</li>
          <li><b className="text-ink">Mukofotni oling.</b> Pulni markazdan naqd yoki kartaga olasiz.</li>
        </ol>

        <div className="mt-8 rounded-[2rem] border border-line bg-cream p-6 shadow-[0_40px_80px_-50px_rgba(0,0,0,0.35)] sm:p-8">
          {result ? (
            <div>
              <h2 className="flex items-center gap-2 font-display text-xl font-bold"><Handshake size={22} className="text-forest" /> {result.existing ? "Siz allaqaçon hamkorsiz" : "Anketa qabul qilindi"}</h2>
              <p className="mt-2 text-sm leading-6 text-ink/70">Şu havolani tanişlaringizga yuboring. Havolani saqlab qöying: keyin ham şu havola işlaydi.</p>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <code className="min-w-0 flex-1 truncate rounded-xl bg-white px-3 py-3 text-sm">{partnerLink(result.slug)}</code>
                <button type="button" onClick={() => copy(partnerLink(result.slug))} className="inline-flex items-center gap-1.5 rounded-full bg-forest px-4 py-3 text-sm font-semibold text-cream">
                  {copied ? <><Check size={16} /> Nusxalandi</> : <><Copy size={16} /> Nusxalaş</>}
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={submit} className="space-y-4">
              <div>
                <label htmlFor="partner-name" className={labelClass}>Ism va familiyangiz <span className="text-red-500">*</span></label>
                <div className="relative">
                  <UserRound size={17} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink/35" />
                  <input id="partner-name" required minLength={3} maxLength={160} value={fullName} onChange={(e) => setFullName(e.target.value)} className={inputClass} placeholder="Masalan, Hulkar Karimova" />
                </div>
              </div>
              <div>
                <label htmlFor="partner-phone" className={labelClass}>Telefon raqamingiz <span className="text-red-500">*</span></label>
                <div className="relative">
                  <Phone size={17} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink/35" />
                  <PhoneInput id="partner-phone" required value={phone} onChange={setPhone} className={inputClass} />
                </div>
              </div>
              <div>
                <label htmlFor="partner-about" className={labelClass}>Özingiz haqingizda <span className="font-normal text-ink/40">(ixtiyoriy)</span></label>
                <textarea id="partner-about" maxLength={1000} rows={3} value={about} onChange={(e) => setAbout(e.target.value)}
                  className="w-full rounded-2xl border border-line bg-white px-4 py-3 text-[15px] outline-none focus:border-forest focus:ring-4 focus:ring-forest/10"
                  placeholder="Kimsiz, qayerda işlaysiz, kimlarni taklif qila olasiz" />
              </div>
              {error && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</p>}
              <button type="submit" disabled={busy} className="w-full rounded-full bg-forest py-4 text-[15px] font-bold text-cream transition hover:bg-forest/90 disabled:opacity-60">
                {busy ? "Yuborilmoqda…" : "Hamkor böliş"}
              </button>
            </form>
          )}
        </div>
      </div>
    </main>
  );
}
