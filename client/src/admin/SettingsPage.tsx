import { useEffect, useState, type FormEvent } from "react";
import { KeyRound, Settings } from "lucide-react";
import { changePassword, getSettings, saveSettings } from "../services/academicApi";
import { getAdminUser, getUserRole } from "../services/auth";
import { ErrorNote } from "./studentUi";
import { MyAvatar } from "./FileUpload";
import MyKpiCard from '../results/MyKpiCard';
import { inputClass, primaryButton } from "./ui";

export default function SettingsPage() {
  const isAdmin = getUserRole() === "superadmin";
  const user = getAdminUser();

  return (
    <div className="admin-page">
      <div className="admin-page-title">
        <span className="admin-page-icon"><Settings size={24} /></span>
        <div>
          <h2>Sozlamalar</h2>
          <p>{user ? `${user.fullName} · ${user.email}` : "Shaxsiy va markaz sozlamalari."}</p>
        </div>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-gray-200 bg-white p-6"><MyAvatar /></section>
        <PasswordCard />
        {isAdmin && <CenterCard />}
        {!isAdmin && <div className="lg:col-span-2"><MyKpiCard /></div>}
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

function PasswordCard() {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [repeat, setRepeat] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setDone(false);
    if (next !== repeat) {
      setError("Yangi parollar bir xil emas.");
      return;
    }
    setSaving(true);
    try {
      await changePassword(current, next);
      setDone(true);
      setCurrent("");
      setNext("");
      setRepeat("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Parolni almashtirib bo‘lmadi.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit}>
      <Card icon={<KeyRound size={18} />} title="Parolni almashtirish">
        <ErrorNote message={error} />
        {done && <p role="status" className="rounded-xl bg-green-50 px-4 py-3 text-sm text-green-800">Parol almashtirildi.</p>}
        <label className="block text-sm font-semibold text-gray-700">Joriy parol
          <input type="password" required autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} className={`mt-1.5 ${inputClass}`} />
        </label>
        <label className="block text-sm font-semibold text-gray-700">Yangi parol (kamida 8 belgi)
          <input type="password" required minLength={8} maxLength={128} autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} className={`mt-1.5 ${inputClass}`} />
        </label>
        <label className="block text-sm font-semibold text-gray-700">Yangi parolni takrorlang
          <input type="password" required minLength={8} maxLength={128} autoComplete="new-password" value={repeat} onChange={(e) => setRepeat(e.target.value)} className={`mt-1.5 ${inputClass}`} />
        </label>
        <button type="submit" disabled={saving} className={primaryButton}>{saving ? "Saqlanmoqda…" : "Parolni almashtirish"}</button>
      </Card>
    </form>
  );
}

function CenterCard() {
  const [centerName, setCenterName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [capacity, setCapacity] = useState(15);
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
        setCapacity(s.defaultGroupCapacity);
        setLoaded(true);
      })
      .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "Sozlamalarni yuklab bo‘lmadi."));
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
      setError(cause instanceof Error ? cause.message : "Sozlamalarni saqlab bo‘lmadi.");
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
        <label className="block text-sm font-semibold text-gray-700">Yangi guruh uchun standart sig‘im
          <input type="number" required min={1} max={200} disabled={!loaded} value={capacity} onChange={(e) => setCapacity(Number(e.target.value))} className={`mt-1.5 ${inputClass}`} />
        </label>
        <button type="submit" disabled={saving || !loaded} className={primaryButton}>{saving ? "Saqlanmoqda…" : "Saqlash"}</button>
      </Card>
    </form>
  );
}
