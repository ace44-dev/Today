import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { ArrowLeft, CheckCircle2 } from "lucide-react";

const API_URL = (import.meta.env.VITE_API_URL ?? "/api").replace(/\/$/, "");

type Option = { id: number; name: string };
type QuestionType = "text" | "textarea" | "year" | "phone" | "yesno" | "choice" | "subjects" | "filial";
type Question = { key: string; label: string; type: QuestionType; options?: string[]; placeholder?: string };
type Section = { title: string; questions: Question[] };
type Position = { key: string; label: string; form: "teacher" | "manager" };
type Form = { filials: Option[]; subjects: string[]; positions: Position[]; forms: Record<Position["form"], Section[]> };
type Answers = Record<string, string | string[] | number>;

const field = "w-full rounded-xl border border-gray-300 bg-white px-4 py-3 text-base text-gray-900 outline-none transition focus:border-green-600 focus:ring-2 focus:ring-green-600/20";
const chip = (on: boolean) => `rounded-full border px-4 py-2 text-sm font-semibold transition ${on ? "border-green-700 bg-green-700 text-white" : "border-gray-300 bg-white text-gray-700 hover:border-gray-400"}`;

/** Ochiq ishga kirish anketasi (QR kod orqali ham ochiladi): lavozim tanlanadi, keyin o'sha lavozim anketasi. */
export default function VacancyPage() {
  const [params] = useSearchParams();
  const [form, setForm] = useState<Form | null>(null);
  const [loadError, setLoadError] = useState("");
  const [positionKey, setPositionKey] = useState("");
  const [answers, setAnswers] = useState<Answers>({});
  const [website, setWebsite] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState<null | { duplicate: boolean }>(null);

  useEffect(() => {
    document.title = "Işga ariza — Today Ta’lim";
    fetch(`${API_URL}/public/vacancy/form`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("Shakl yuklanmadi"))))
      .then((data: Form) => setForm(data))
      .catch(() => setLoadError("Shakl yuklanmadi. Internetni tekşirib, sahifani yangilang."));
  }, []);

  const lockedFilial = form?.filials.find((f) => String(f.id) === (params.get("f") ?? ""));
  const position = form?.positions.find((p) => p.key === positionKey);
  const sections = useMemo(() => (form && position ? form.forms[position.form] : []), [form, position]);

  const set = (key: string, value: string | string[] | number) => setAnswers((a) => ({ ...a, [key]: value }));
  const choose = (key: string) => {
    setPositionKey(key);
    setError("");
    window.scrollTo({ top: 0 });
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true); setError("");
    try {
      const response = await fetch(`${API_URL}/public/vacancy/apply`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ position: positionKey, answers, lockedFilialId: lockedFilial?.id, website: website || undefined }),
      });
      const payload = await response.json().catch(() => ({})) as { message?: string | string[]; duplicate?: boolean };
      if (!response.ok) throw new Error(Array.isArray(payload.message) ? payload.message[0] : payload.message || "Yuborib bölmadi, qayta urinib köring");
      setDone({ duplicate: !!payload.duplicate });
      window.scrollTo({ top: 0 });
    } catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  };

  if (done) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center px-6 text-center">
        <CheckCircle2 size={56} className="text-green-600" aria-hidden />
        <h1 className="mt-5 text-2xl font-bold text-gray-900">{done.duplicate ? "Arizangiz allaqaçon qabul qilingan" : "Anketangiz qabul qilindi"}</h1>
        <p className="mt-2 text-gray-600">HR bölimi körib çiqib, sizning raqamingizga boğlanadi.</p>
      </main>
    );
  }

  const renderQuestion = (q: Question, number: number) => {
    const id = `q-${q.key}`;
    const label = <span className="mb-2 block text-[15px] font-semibold leading-6 text-gray-900">{number}. {q.label}</span>;
    const value = answers[q.key];
    switch (q.type) {
      case "yesno":
      case "choice": {
        const options = q.type === "yesno" ? ["Ha", "Yöq"] : q.options ?? [];
        return (
          <fieldset key={q.key}><legend className="contents">{label}</legend>
            <div className="flex flex-wrap gap-2">
              {options.map((o) => <button key={o} type="button" aria-pressed={value === o} className={chip(value === o)} onClick={() => set(q.key, o)}>{o}</button>)}
            </div>
          </fieldset>
        );
      }
      case "subjects": {
        const list = Array.isArray(value) ? value : [];
        const toggle = (s: string) => set(q.key, list.includes(s) ? list.filter((x) => x !== s) : [...list, s]);
        return (
          <fieldset key={q.key}><legend className="contents">{label}</legend>
            <div className="flex flex-wrap gap-2">
              {form!.subjects.map((s) => <button key={s} type="button" aria-pressed={list.includes(s)} className={chip(list.includes(s))} onClick={() => toggle(s)}>{s}</button>)}
            </div>
            <input className={`${field} mt-3`} value={String(answers[`${q.key}Other`] ?? "")} onChange={(e) => set(`${q.key}Other`, e.target.value)}
              placeholder="Röyxatda yöq bölsa, şu yerga yozing" maxLength={200} aria-label="Boşqa fan" />
          </fieldset>
        );
      }
      case "filial":
        if (lockedFilial) return null;
        return (
          <label key={q.key} htmlFor={id} className="block">{label}
            <select id={id} className={field} value={String(value ?? "")} onChange={(e) => set(q.key, Number(e.target.value))} required>
              <option value="">Tanlang</option>
              {form!.filials.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
            </select>
          </label>
        );
      case "textarea":
        return (
          <label key={q.key} htmlFor={id} className="block">{label}
            <textarea id={id} className={`${field} h-24 resize-y`} value={String(value ?? "")} onChange={(e) => set(q.key, e.target.value)} required maxLength={1500} />
          </label>
        );
      default:
        return (
          <label key={q.key} htmlFor={id} className="block">{label}
            <input id={id} className={field} value={String(value ?? "")} onChange={(e) => set(q.key, e.target.value)} required placeholder={q.placeholder}
              type={q.type === "phone" ? "tel" : "text"} inputMode={q.type === "phone" ? "tel" : q.type === "year" ? "numeric" : undefined}
              autoComplete={q.key === "fullName" ? "name" : q.type === "phone" ? "tel" : "off"} maxLength={q.type === "year" ? 4 : q.type === "phone" ? 30 : 200} />
          </label>
        );
    }
  };

  let counter = 0;
  return (
    <main className="mx-auto min-h-dvh max-w-2xl px-5 py-8 sm:py-12">
      <p className="text-sm font-semibold text-green-700">Today Ta’lim</p>
      <h1 className="mt-1 text-3xl font-bold tracking-tight text-gray-900">{position ? `${position.label}: söröv anketasi` : "Işga ariza"}</h1>
      <p className="mt-2 text-gray-600">{position ? "Hamma savolga javob bering. HR bölimi anketangizni körib çiqib, siz bilan boğlanadi." : "Qaysi lavozimga ariza berayotganingizni tanlang."}</p>
      {lockedFilial && <p className="mt-4 inline-block rounded-full bg-green-50 px-3 py-1 text-sm font-semibold text-green-800">{lockedFilial.name} filiali</p>}

      {loadError ? <p className="mt-8 rounded-xl bg-red-50 px-4 py-3 text-red-700" role="alert">{loadError}</p> : !form ? <p className="mt-8 text-gray-500">Yuklanmoqda…</p> : !position ? (
        <div className="mt-7 grid gap-3 sm:grid-cols-2">
          {form.positions.map((p) => (
            <button key={p.key} type="button" onClick={() => choose(p.key)}
              className="rounded-2xl border border-gray-200 bg-white px-5 py-4 text-left text-base font-semibold text-gray-900 shadow-sm transition hover:border-green-600 hover:shadow">
              {p.label}
            </button>
          ))}
        </div>
      ) : (
        <form onSubmit={submit} className="mt-6 space-y-8">
          <button type="button" onClick={() => setPositionKey("")} className="inline-flex items-center gap-1.5 text-sm font-semibold text-gray-600 hover:text-gray-900">
            <ArrowLeft size={16} aria-hidden /> Boşqa lavozimni tanlaş
          </button>
          {sections.map((section, si) => (
            <section key={section.title} className="space-y-5 rounded-2xl border border-gray-200 bg-white p-5 sm:p-6">
              <h2 className="text-lg font-bold text-gray-900">{si + 1}. {section.title}</h2>
              {section.questions.map((q) => (q.type === "filial" && lockedFilial ? null : renderQuestion(q, ++counter)))}
            </section>
          ))}
          {/* Yashirin tuzoq maydon: odam ko'rmaydi, bot to'ldiradi. */}
          <div aria-hidden="true" style={{ position: "absolute", left: "-9999px", height: 0, overflow: "hidden" }}>
            <label>Veb-sayt<input tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} /></label>
          </div>
          {error && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">{error}</p>}
          <button type="submit" disabled={busy} className="w-full rounded-xl bg-gray-900 px-5 py-4 text-base font-semibold text-white transition hover:bg-gray-800 disabled:opacity-60">
            {busy ? "Yuborilmoqda…" : "Anketani yuboriş"}
          </button>
        </form>
      )}
    </main>
  );
}
