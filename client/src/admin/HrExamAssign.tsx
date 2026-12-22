import { useCallback, useEffect, useState } from "react";
import { Copy, ExternalLink, KeyRound, Monitor, Search, Send, X } from "lucide-react";
import {
  assignExamRandom, cancelExamAssignment, listAssignableEmployees, getExamCredentials, listExamAssignments, listExamSubjects, startExamOnDevice,
  type AssignableEmployee, type ExamAssignment, type ExamSubjectChoice,
} from "../services/hrApi";
import { ErrorNote } from "./studentUi";
import StaffExamDevice from "./StaffExamDevice";
import { Badge, Dialog, inputClass, primaryButton, secondaryButton } from "./ui";

/** Planşetda ochiladigan xodim imtihoni sahifasi: doim asosiy saytda (hr. subdomenida emas). */
const kioskUrl = () => `${window.location.origin.replace(/\/\/hr\./, "//")}/xodim-imtihon`;

const stateOf = (a: ExamAssignment) => {
  if (a.status === "pending") return { label: "Kutilmoqda", cls: "bg-amber-50 text-amber-700" };
  if (a.status === "started") return { label: "Topşirmoqda", cls: "bg-blue-50 text-blue-700" };
  if (a.needsGrading) return { label: "Baholanmoqda", cls: "bg-blue-50 text-blue-700" };
  return { label: `${a.level ? `${a.level.level} · ` : ""}${a.score ?? 0} / ${a.maxScore ?? 0} ball`, cls: "bg-green-50 text-green-700" };
};

/** Imtihon boşlaş: fan tanlanadi, har xodimga nashr qilingan varaqlardan tasodifiy, oldin ishlamagani tüşadi. */
export default function HrExamAssign({ onChanged }: { onChanged?: () => void }) {
  const [subjects, setSubjects] = useState<ExamSubjectChoice[]>([]);
  const [employees, setEmployees] = useState<AssignableEmployee[]>([]);
  const [assignments, setAssignments] = useState<ExamAssignment[]>([]);
  const [subject, setSubject] = useState("");
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [device, setDevice] = useState<{ attemptId: number; name: string } | null>(null);
  const [creds, setCreds] = useState<{ name: string; title: string; code: string; password: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const load = useCallback(() => listExamAssignments().then(setAssignments).catch((err: Error) => setError(err.message)), []);
  useEffect(() => {
    void listExamSubjects().then(setSubjects).catch((err: Error) => setError(err.message));
    void load();
  }, [load]);
  useEffect(() => {
    const timer = window.setTimeout(() => { listAssignableEmployees(search).then(setEmployees).catch((err: Error) => setError(err.message)); }, 250);
    return () => window.clearTimeout(timer);
  }, [search]);

  const chosen = subjects.find((s) => s.subject === subject) ?? null;
  const toggle = (id: number) => setPicked((prev) => { const next = new Set(prev); if (next.has(id)) next.delete(id); else next.add(id); return next; });

  const submit = async () => {
    if (!subject || picked.size === 0) return;
    setBusy(true); setError(""); setNote("");
    try {
      const r = await assignExamRandom(subject, [...picked]);
      setNote(`${r.created} ta xodimga tayinlandi${r.skipped ? `, ${r.skipped} tasida ${subject} imtihoni allaqachon kutilmoqda` : ""}${r.repeated ? `. ${r.repeated} tasida hamma varaq ishlangan, eng eskisi qaytarildi` : ""}.`);
      setPicked(new Set()); await load(); onChanged?.();
    } catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  };
  const startHere = async (a: ExamAssignment) => {
    try { const { attemptId } = await startExamOnDevice(a.id); setDevice({ attemptId, name: a.employeeName }); setError(""); }
    catch (err) { setError((err as Error).message); }
  };
  const showCredentials = async (a: ExamAssignment) => {
    try { const c = await getExamCredentials(a.id); setCreds({ name: a.employeeName, title: a.paperTitle, code: c.code, password: c.password }); setError(""); }
    catch (err) { setError((err as Error).message); }
  };
  const copyLink = () => { void navigator.clipboard?.writeText(kioskUrl()).then(() => { setCopied(true); window.setTimeout(() => setCopied(false), 1500); }); };
  const cancel = async (id: number) => {
    try { await cancelExamAssignment(id); await load(); } catch (err) { setError((err as Error).message); }
  };

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <section className="rounded-2xl border border-gray-200 bg-white p-4">
        <h2 className="mb-3 text-base font-semibold text-gray-900">Fan imtihonini tayinlaş</h2>
        <ErrorNote message={error} />
        {note && <p className="mb-3 rounded-xl bg-green-50 px-3 py-2 text-sm text-green-700">{note}</p>}
        <label className="mb-1 block text-sm font-semibold text-gray-700" htmlFor="exam-subject">Fan</label>
        <select id="exam-subject" className={`${inputClass} mb-1`} value={subject} onChange={(e) => setSubject(e.target.value)}>
          <option value="">Fanni tanlang</option>
          {subjects.map((s) => <option key={s.subject} value={s.subject}>{s.subject} · {s.papers} ta varaq</option>)}
        </select>
        {subjects.length === 0 && <p className="mb-3 text-xs text-gray-500">Nashr qilingan xodim varag‘i yöq. «Fan imtihonlari» bölimida varaq yarating va nashr qiling.</p>}
        {chosen && <p className="mb-3 text-xs text-gray-500">Har xodimga {chosen.papers} ta varaqdan tasodifiy biri tüşadi. Xodim avval ishlagan varaq (imtihon yoki mashq) takrorlanmaydi.</p>}
        <div className="relative mb-3 mt-3">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input className={`${inputClass} pl-9`} placeholder="Xodim ismi bo‘yicha qidirish" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Xodimni qidirish" />
        </div>
        <ul className="mb-4 max-h-80 divide-y divide-gray-100 overflow-y-auto rounded-xl border border-gray-100">
          {employees.length === 0 && <li className="px-3 py-6 text-center text-sm text-gray-500">Xodim topilmadi.</li>}
          {employees.map((e) => (
            <li key={e.id}>
              <label className="flex cursor-pointer items-center gap-3 px-3 py-2.5 hover:bg-gray-50">
                <input type="checkbox" checked={picked.has(e.id)} onChange={() => toggle(e.id)} className="h-4 w-4" />
                <span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-gray-900">{e.name}</span>
                  <span className="block text-xs text-gray-500">{[e.departmentName, e.filialName].filter(Boolean).join(" · ")}</span></span>
              </label>
            </li>
          ))}
        </ul>
        <button type="button" className={primaryButton} disabled={busy || !subject || picked.size === 0} onClick={() => void submit()}>
          <Send size={16} />Imtihonni tayinlaş{picked.size > 0 ? ` (${picked.size})` : ""}
        </button>
      </section>

      <section className="rounded-2xl border border-gray-200 bg-white p-4">
        <h2 className="mb-1 text-base font-semibold text-gray-900">Tayinlangan fan imtihonlari</h2>
        <p className="mb-3 flex flex-wrap items-center gap-2 text-sm text-gray-600">
          Xodim planşet yoki kompyuterda <b className="break-all">{kioskUrl()}</b> sahifasini ochib, o‘z kodi bilan kiradi.
          <button type="button" className={secondaryButton} onClick={copyLink}><Copy size={14} />{copied ? "Nusxalandi" : "Havolani nusxalash"}</button>
          <a href={kioskUrl()} target="_blank" rel="noreferrer" className={secondaryButton}><ExternalLink size={14} />Ochish</a>
        </p>
        {assignments.length === 0 ? (
          <p className="rounded-xl border border-dashed border-gray-200 px-3 py-10 text-center text-sm text-gray-500">Hali fan imtihoni tayinlanmagan.</p>
        ) : (
          <ul className="divide-y divide-gray-100">
            {assignments.map((a) => {
              const st = stateOf(a);
              return (
                <li key={a.id} className="flex items-center gap-3 py-3">
                  <span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-gray-900">{a.employeeName}</span>
                    <span className="block truncate text-xs text-gray-500">{a.paperTitle} · {a.subject} · {a.createdAt.slice(0, 10)}</span></span>
                  <Badge className={st.cls}>{st.label}</Badge>
                  {(a.status === "pending" || a.status === "started") && (
                    <>
                      <button type="button" className={primaryButton} onClick={() => void showCredentials(a)}><KeyRound size={14} />Kod va parol</button>
                      <button type="button" className={secondaryButton} title="HR nomidan shu qurilmada topşirish" onClick={() => void startHere(a)}><Monitor size={14} />{a.status === "started" ? "Davom" : "Shu qurilmada"}</button>
                    </>
                  )}
                  {a.status === "pending" && <button type="button" className={secondaryButton} onClick={() => void cancel(a.id)} aria-label={`${a.employeeName} imtihonini bekor qilish`}><X size={14} /></button>}
                </li>
              );
            })}
          </ul>
        )}
      </section>
      {creds && (
        <Dialog title="Imtihonga kirish" description={`${creds.name} · ${creds.title}`} onClose={() => setCreds(null)}>
          <div className="space-y-3 text-center">
            <div className="rounded-2xl bg-gray-50 p-4"><p className="text-xs text-gray-500">Imtihon kodi</p><p className="mt-1 select-all font-mono text-3xl font-semibold tracking-widest text-gray-900">{creds.code}</p></div>
            <div className="rounded-2xl bg-gray-50 p-4"><p className="text-xs text-gray-500">Parol</p><p className="mt-1 select-all font-mono text-3xl font-semibold tracking-widest text-gray-900">{creds.password}</p></div>
            <p className="text-sm text-gray-600">Xodim <b>{kioskUrl()}</b> sahifasida shu kod va parol bilan kiradi va «Boşlaş» bosadi.</p>
            <button type="button" className={secondaryButton} onClick={() => setCreds(null)}>Yopiş</button>
          </div>
        </Dialog>
      )}
      {device && <StaffExamDevice attemptId={device.attemptId} employeeName={device.name} onClose={() => { setDevice(null); void load(); }} />}
    </div>
  );
}
