import { useEffect, useState, type FormEvent } from "react";
import { asGroupCapacity, DEFAULT_GROUP_CAPACITY, GROUP_CAPACITIES } from "../lib/groupCapacity";
import { Navigate } from "react-router-dom";
import { Settings } from "lucide-react";
import { getSettings, saveSettings } from "../services/academicApi";
import { getUserRole } from "../services/auth";
import { ErrorNote } from "./studentUi";
import FeedbackSettings from "./FeedbackSettings";
import { inputClass, primaryButton } from "./ui";

/** Markaz sozlamalari: faqat superadmin. Shaxsiy login va parol har kimning profil oynasida (ismni bosing). */
export default function SettingsPage() {
  if (getUserRole() !== "superadmin") return <Navigate to="/" replace />;

  return (
    <div className="admin-page">
      <div className="admin-page-title">
        <span className="admin-page-icon"><Settings size={24} /></span>
        <div>
          <h2>Sozlamalar</h2>
          <p>Markaz ma’lumotlari, guruhlar uçun standart qiymatlar va öquvçi baholaşi.</p>
        </div>
      </div>

      <div className="max-w-3xl space-y-6">
        <div className="max-w-xl"><CenterCard /></div>
        <FeedbackSettings />
      </div>
    </div>
  );
}

function Card({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-6">
      <h3 className="mb-4 flex items-center gap-2 text-base font-bold text-gray-900">{icon}{title}</h3>
      <div className="space-y-4">{children}</div>
    </section>
  );
}

function CenterCard() {
  const [centerName, setCenterName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [capacity, setCapacity] = useState(DEFAULT_GROUP_CAPACITY);
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  useEffect(() => {
    getSettings()
      .then((s) => {
        setCenterName(s.centerName);
        setPhone(s.phone);
        setAddress(s.address);
        setCapacity(asGroupCapacity(s.defaultGroupCapacity));
        setLoaded(true);
      })
      .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "Sozlamalarni yuklab bölmadi."));
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setDone(false);
    try {
      await saveSettings({ centerName: centerName.trim(), phone: phone.trim(), address: address.trim(), defaultGroupCapacity: capacity });
      setDone(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Sozlamalarni saqlab bölmadi.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit}>
      <Card icon={<Settings size={18} />} title="Markaz sozlamalari">
        <ErrorNote message={error} />
        {done && <p role="status" className="rounded-xl bg-green-50 px-4 py-3 text-sm text-green-800">Sozlamalar saqlandi.</p>}
        <label className="block text-sm font-semibold text-gray-700">Markaz nomi
          <input required maxLength={150} disabled={!loaded} value={centerName} onChange={(e) => setCenterName(e.target.value)} className={`mt-1.5 ${inputClass}`} />
        </label>
        <label className="block text-sm font-semibold text-gray-700">Telefon
          <input maxLength={50} disabled={!loaded} value={phone} onChange={(e) => setPhone(e.target.value)} className={`mt-1.5 ${inputClass}`} />
        </label>
        <label className="block text-sm font-semibold text-gray-700">Manzil
          <input maxLength={300} disabled={!loaded} value={address} onChange={(e) => setAddress(e.target.value)} className={`mt-1.5 ${inputClass}`} />
        </label>
        <label className="block text-sm font-semibold text-gray-700">Yangi guruh uçun standart siğim
          <select required disabled={!loaded} value={capacity} onChange={(e) => setCapacity(Number(e.target.value))} className={`mt-1.5 ${inputClass}`}>
            {GROUP_CAPACITIES.map((n) => <option key={n} value={n}>{n} öquvçi</option>)}
          </select>
          <span className="mt-1 block text-xs font-normal text-gray-500">Guruh faqat 16, 18, 20 yoki 24 öquvçiga oçiladi.</span>
        </label>
        <button type="submit" disabled={saving || !loaded} className={primaryButton}>{saving ? "Saqlanmoqda…" : "Saqlaş"}</button>
      </Card>
    </form>
  );
}
