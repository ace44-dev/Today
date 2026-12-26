import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { CheckCircle2 } from "lucide-react";
import DayInput from "../components/DayInput";

const API_URL = (import.meta.env.VITE_API_URL ?? "/api").replace(/\/$/, "");
type Option = { id: number; name: string };
type Form = { filials: Option[]; departments: Option[] };

const field = "w-full rounded-xl border border-gray-300 bg-white px-4 py-3 text-base text-gray-900 outline-none transition focus:border-green-600 focus:ring-2 focus:ring-green-600/20";

/** Ochiq ariza shakli: QR kod orqali ochiladi, login talab qilinmaydi. */
export default function VacancyPage() {
  const [params] = useSearchParams();
  const [form, setForm] = useState<Form | null>(null);
  const [loadError, setLoadError] = useState("");
  const [values, setValues] = useState({ fullName: "", phone: "", filialId: params.get("f") ?? "", departmentId: "", birthDate: "", education: "", experience: "", about: "", website: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState<null | { duplicate: boolean }>(null);

  useEffect(() => {
    document.title = "Ishga ariza — Today Ta’lim";
    fetch(`${API_URL}/public/vacancy/form`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("Shakl yuklanmadi"))))
      .then((data: Form) => {
        setForm(data);
        setValues((v) => (data.filials.some((f) => String(f.id) === v.filialId) ? v : { ...v, filialId: data.filials.length === 1 ? String(data.filials[0].id) : "" }));
      })
      .catch(() => setLoadError("Shakl yuklanmadi. Internetni tekşirib, sahifani yangilang."));
  }, []);

  const set = (key: keyof typeof values) => (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setValues((v) => ({ ...v, [key]: event.target.value }));

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true); setError("");
    try {
      const body = {
        ...values, filialId: Number(values.filialId), departmentId: values.departmentId ? Number(values.departmentId) : undefined,
        birthDate: values.birthDate || undefined, education: values.education || undefined, experience: values.experience || undefined, about: values.about || undefined,
      };
      const response = await fetch(`${API_URL}/public/vacancy/apply`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const payload = await response.json().catch(() => ({})) as { message?: string | string[]; duplicate?: boolean };
      if (!response.ok) throw new Error(Array.isArray(payload.message) ? payload.message[0] : payload.message || "Yuborib bölmadi, qayta urinib köring");
      setDone({ duplicate: !!payload.duplicate });
    } catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  };

  const lockedFilial = form?.filials.find((f) => String(f.id) === (params.get("f") ?? ""));

  if (done) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center px-6 text-center">
        <CheckCircle2 size={56} className="text-green-600" aria-hidden />
        <h1 className="mt-5 text-2xl font-bold text-gray-900">{done.duplicate ? "Arizangiz allaqachon qabul qilingan" : "Arizangiz qabul qilindi"}</h1>
        <p className="mt-2 text-gray-600">HR bölimi ko‘rib çiqib, sizning raqamingizga bog‘lanadi.</p>
      </main>
    );
  }

  return (
    <main className="mx-auto min-h-dvh max-w-xl px-5 py-8 sm:py-12">
      <p className="text-sm font-semibold text-green-700">Today Ta’lim</p>
      <h1 className="mt-1 text-3xl font-bold tracking-tight text-gray-900">Ishga ariza</h1>
      <p className="mt-2 text-gray-600">Ma’lumotlaringizni qoldiring, HR bölimi siz bilan bog‘lanadi. 2 daqiqa vaqt oladi.</p>
      {lockedFilial && <p className="mt-4 inline-block rounded-full bg-green-50 px-3 py-1 text-sm font-semibold text-green-800">{lockedFilial.name} filiali</p>}

      {loadError ? <p className="mt-8 rounded-xl bg-red-50 px-4 py-3 text-red-700" role="alert">{loadError}</p> : !form ? <p className="mt-8 text-gray-500">Yuklanmoqda…</p> : (
        <form onSubmit={submit} className="mt-7 space-y-5">
          <label className="block"><span className="mb-1.5 block text-sm font-semibold text-gray-800">Ism-familiya</span>
            <input className={field} value={values.fullName} onChange={set("fullName")} placeholder="Familiya Ism Sharif" autoComplete="name" required minLength={5} maxLength={160} /></label>
          <label className="block"><span className="mb-1.5 block text-sm font-semibold text-gray-800">Telefon raqami</span>
            <input className={field} value={values.phone} onChange={set("phone")} placeholder="90 123 45 67" type="tel" inputMode="tel" autoComplete="tel" required maxLength={30} /></label>
          {!lockedFilial && (
            <label className="block"><span className="mb-1.5 block text-sm font-semibold text-gray-800">Filial</span>
              <select className={field} value={values.filialId} onChange={set("filialId")} required>
                <option value="">Tanlang</option>
                {form.filials.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
              </select></label>
          )}
          {form.departments.length > 0 && (
            <label className="block"><span className="mb-1.5 block text-sm font-semibold text-gray-800">Qaysi bölimda işlamoqçisiz? <span className="font-normal text-gray-400">(ixtiyoriy)</span></span>
              <select className={field} value={values.departmentId} onChange={set("departmentId")}>
                <option value="">Bilmayman</option>
                {form.departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select></label>
          )}
          <div className="grid gap-5 sm:grid-cols-2">
            <label className="block"><span className="mb-1.5 block text-sm font-semibold text-gray-800">Tug‘ilgan sana <span className="font-normal text-gray-400">(kun.oy.yil, ixtiyoriy)</span></span>
              <DayInput className={field} min="1940-01-01" value={values.birthDate} onChange={(iso) => setValues((v) => ({ ...v, birthDate: iso }))} max={new Date().toISOString().slice(0, 10)} /></label>
            <label className="block"><span className="mb-1.5 block text-sm font-semibold text-gray-800">Ma’lumoti <span className="font-normal text-gray-400">(ixtiyoriy)</span></span>
              <input className={field} value={values.education} onChange={set("education")} placeholder="Masalan: oliy, til fakulteti" maxLength={200} /></label>
          </div>
          <label className="block"><span className="mb-1.5 block text-sm font-semibold text-gray-800">Ish tajribangiz <span className="font-normal text-gray-400">(ixtiyoriy)</span></span>
            <textarea className={`${field} h-28 resize-y`} value={values.experience} onChange={set("experience")} maxLength={1500} /></label>
          <label className="block"><span className="mb-1.5 block text-sm font-semibold text-gray-800">O‘zingiz haqingizda <span className="font-normal text-gray-400">(ixtiyoriy)</span></span>
            <textarea className={`${field} h-24 resize-y`} value={values.about} onChange={set("about")} maxLength={1500} /></label>
          {/* Yashirin tuzoq maydon: odam ko'rmaydi, bot to'ldiradi. */}
          <div aria-hidden="true" style={{ position: "absolute", left: "-9999px", height: 0, overflow: "hidden" }}>
            <label>Veb-sayt<input tabIndex={-1} autoComplete="off" value={values.website} onChange={set("website")} /></label>
          </div>
          {error && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">{error}</p>}
          <button type="submit" disabled={busy} className="w-full rounded-xl bg-gray-900 px-5 py-4 text-base font-semibold text-white transition hover:bg-gray-800 disabled:opacity-60">
            {busy ? "Yuborilmoqda…" : "Ariza yuboriş"}
          </button>
        </form>
      )}
    </main>
  );
}
