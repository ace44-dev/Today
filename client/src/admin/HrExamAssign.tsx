import { useCallback, useEffect, useState } from "react";
import { CalendarClock, Copy, ExternalLink, KeyRound, MapPin, Monitor, Search, Send, X } from "lucide-react";
import {
  assignExamRandom, cancelExamAssignment, listAssignableEmployees, getEmployeeExamAccess, listExamAssignments, listExamSubjects, listTestDepartments, startExamOnDevice,
  type AssignableEmployee, type ExamAssignment, type ExamSubjectChoice, type ExamTargetKind, type TestDepartment,
} from "../services/hrApi";
import { getMyFilials, type FilialLite } from "../services/filialApi";
import TimeInput from "../components/TimeInput";
import DayInput from "../components/DayInput";
import { ErrorNote } from "./studentUi";
import StaffExamDevice from "./StaffExamDevice";
import { kioskUrl } from "./kioskUrl";
import { Badge, Dialog, inputClass, primaryButton, secondaryButton } from "./ui";

/** Tanlov tugmasi: tizimdagi tablar kabi tanlangani to'q ko'k-qora. */
const chip = (on: boolean) => `rounded-full border px-3.5 py-1.5 text-sm font-semibold transition-colors ${on ? "border-gray-900 bg-gray-900 text-white" : "border-gray-200 bg-white text-gray-700 hover:bg-gray-50"}`;



type Who = "picked" | ExamTargetKind;
const WHO: Array<{ id: Who; label: string }> = [
  { id: "picked", label: "Tanlanganlar" },
  { id: "subject", label: "Fan öqituvçilari" },
  { id: "department", label: "Bölim" },
  { id: "probation", label: "Sinovdagilar" },
  { id: "all", label: "Hamma xodim" },
];
/** Ertangi kun, Toshkent vaqti bilan (YYYY-MM-DD). */
const tomorrow = () => new Date(Date.now() + 29 * 3600_000).toISOString().slice(0, 10);
const hm = (iso: string) => new Date(iso).toLocaleTimeString("ru-RU", { timeZone: "Asia/Tashkent", hour: "2-digit", minute: "2-digit" });
const dm = (iso: string) => new Date(iso).toLocaleDateString("ru-RU", { timeZone: "Asia/Tashkent", day: "2-digit", month: "2-digit" });

const stateOf = (a: ExamAssignment) => {
  if (a.status === "missed") return { label: "Kirmadi", cls: "bg-red-50 text-red-700" };
  if (a.status === "pending") return { label: "Xodim hali boşlamagan", cls: "bg-amber-50 text-amber-700" };
  if (a.status === "started") return { label: "Topşirmoqda", cls: "bg-blue-50 text-blue-700" };
  if (a.needsGrading) return { label: "Baholanmoqda", cls: "bg-blue-50 text-blue-700" };
  return { label: `${a.level ? `${a.level.level} · ` : ""}${a.score ?? 0} / ${a.maxScore ?? 0} ball`, cls: "bg-green-50 text-green-700" };
};

/** Imtihon boşlaş: fan tanlanadi, har xodimga nashr qilingan varaqlardan tasodifiy, oldin ishlamagani tüşadi. */
export default function HrExamAssign({ onChanged, initialSubject = "" }: { onChanged?: () => void; initialSubject?: string }) {
  const [subjects, setSubjects] = useState<ExamSubjectChoice[]>([]);
  const [employees, setEmployees] = useState<AssignableEmployee[]>([]);
  const [assignments, setAssignments] = useState<ExamAssignment[]>([]);
  const [subject, setSubject] = useState(initialSubject);
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [device, setDevice] = useState<{ attemptId: number; name: string } | null>(null);
  const [creds, setCreds] = useState<{ name: string; title: string; code: string; password: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [who, setWho] = useState<Who>("picked");
  const [departments, setDepartments] = useState<TestDepartment[]>([]);
  const [departmentId, setDepartmentId] = useState("");
  const [filials, setFilials] = useState<FilialLite[]>([]);
  const [date, setDate] = useState(tomorrow);
  const [minDate] = useState(() => new Date(Date.now() + 5 * 3600_000).toISOString().slice(0, 10));
  const [from, setFrom] = useState("09:00");
  const [to, setTo] = useState("10:30");
  const [mode, setMode] = useState<"online" | "offline">("online");
  const [filialId, setFilialId] = useState("");
  const [room, setRoom] = useState("");

  const load = useCallback(() => listExamAssignments().then(setAssignments).catch((err: Error) => setError(err.message)), []);
  useEffect(() => {
    void listExamSubjects().then(setSubjects).catch((err: Error) => setError(err.message));
    void listTestDepartments().then(setDepartments).catch(() => undefined);
    void getMyFilials().then(setFilials).catch(() => undefined);
    void load();
  }, [load]);
  useEffect(() => {
    const timer = window.setTimeout(() => { listAssignableEmployees(search).then(setEmployees).catch((err: Error) => setError(err.message)); }, 250);
    return () => window.clearTimeout(timer);
  }, [search]);

  const chosen = subjects.find((s) => s.subject === subject) ?? null;
  const toggle = (id: number) => setPicked((prev) => { const next = new Set(prev); if (next.has(id)) next.delete(id); else next.add(id); return next; });

  const ready = Boolean(subject) && (who === "picked" ? picked.size > 0 : who !== "department" || Boolean(departmentId))
    && Boolean(date && from && to) && (mode === "online" || Boolean(filialId));
  const submit = async () => {
    if (!ready) return;
    const groupLabel = WHO.find((w) => w.id === who)?.label ?? "";
    if (who !== "picked" && !window.confirm(`«${groupLabel}» guruhidagi hamma faol xodimga ${subject} imtihoni tayinlanadi va Telegram orqali xabar boradi. Davom etasizmi?`)) return;
    setBusy(true); setError(""); setNote("");
    try {
      const r = await assignExamRandom(
        subject, who === "picked" ? [...picked] : [],
        who === "picked" ? undefined : { kind: who, departmentId: who === "department" ? Number(departmentId) : undefined },
        { date, from, to, mode, filialId: mode === "offline" ? Number(filialId) : null, room: mode === "offline" ? room.trim() || null : null },
      );
      setNote(`${r.created} ta xodimga tayinlandi va xabar yuborildi${r.skipped ? `, ${r.skipped} tasida ${subject} imtihoni allaqachon kutilmoqda` : ""}${r.repeated ? `. ${r.repeated} tasida hamma varaq ishlangan, eng eskisi qaytarildi` : ""}. Belgilangan vaqtda kirmaganlarga oylikdan jarima yoziladi.`);
      setPicked(new Set()); await load(); onChanged?.();
    } catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  };
  const startHere = async (a: ExamAssignment) => {
    try { const { attemptId } = await startExamOnDevice(a.id); setDevice({ attemptId, name: a.employeeName }); setError(""); }
    catch (err) { setError((err as Error).message); }
  };
  const showCredentials = async (a: ExamAssignment) => {
    try { const c = await getEmployeeExamAccess(a.employeeId); setCreds({ name: a.employeeName, title: a.paperTitle, code: c.code, password: c.password }); setError(""); }
    catch (err) { setError((err as Error).message); }
  };
  const copyLink = () => { void navigator.clipboard?.writeText(kioskUrl()).then(() => { setCopied(true); window.setTimeout(() => setCopied(false), 1500); }); };
  const cancel = async (id: number) => {
    try { await cancelExamAssignment(id); await load(); } catch (err) { setError((err as Error).message); }
  };

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <section className="rounded-2xl border border-gray-200 bg-white p-4">
        <h2 className="mb-3 text-base font-semibold text-gray-900">Oylik fan imtihonini tayinlaş</h2>
        <ErrorNote message={error} />
        {note && <p className="mb-3 rounded-xl bg-green-50 px-3 py-2 text-sm text-green-700">{note}</p>}
        <label className="mb-1 block text-sm font-semibold text-gray-700" htmlFor="exam-subject">Fan</label>
        <select id="exam-subject" className={`${inputClass} mb-1`} value={subject} onChange={(e) => setSubject(e.target.value)}>
          <option value="">Fanni tanlang</option>
          {subjects.map((s) => <option key={s.subject} value={s.subject}>{s.subject} · {s.papers} ta varaq</option>)}
        </select>
        {subjects.length === 0 && <p className="mb-3 text-xs text-gray-500">Naşr qilingan varaq yöq. Savol tuzuvchi varaq tayyorlab naşr qilgaç, fan şu yerda çiqadi.</p>}
        {chosen && <p className="mb-3 text-xs text-gray-500">Har xodimga {chosen.papers} ta varaqdan tasodifiy biri tüşadi. Xodim avval ishlagan varaq (imtihon yoki mashq) takrorlanmaydi.</p>}
        <p className="mb-1 mt-3 text-sm font-semibold text-gray-700">Kimlarga</p>
        <div className="mb-3 flex flex-wrap gap-2" role="radiogroup" aria-label="Kimlarga">
          {WHO.map((w) => (
            <button key={w.id} type="button" role="radio" aria-checked={who === w.id} onClick={() => setWho(w.id)}
              className={chip(who === w.id)}>
              {w.label}
            </button>
          ))}
        </div>
        {who === "subject" && <p className="mb-3 text-xs text-gray-500">{subject ? `${subject} fanidan dars beradigan yoki hisobida shu fan yozilgan hamma faol öqituvçi.` : "Avval fanni tanlang."}</p>}
        {who === "probation" && <p className="mb-3 text-xs text-gray-500">Sinov muddatidagi hamma xodim.</p>}
        {who === "all" && <p className="mb-3 text-xs text-gray-500">Tanlangan filialdagi hamma faol va sinovdagi xodim.</p>}
        {who === "department" && (
          <select className={`${inputClass} mb-3`} value={departmentId} onChange={(e) => setDepartmentId(e.target.value)} aria-label="Bölim">
            <option value="">Bölimni tanlang</option>
            {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        )}
        {who === "picked" && <>
        <div className="relative mb-3">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input className={`${inputClass} pl-9`} placeholder="Xodim ismi bo‘yicha qidirish" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Xodimni qidirish" />
        </div>
        <ul className="mb-4 max-h-72 divide-y divide-gray-100 overflow-y-auto rounded-xl border border-gray-200">
          {employees.length === 0 && <li className="px-3 py-6 text-center text-sm text-gray-500">Xodim topilmadi.</li>}
          {employees.map((e) => (
            <li key={e.id}>
              <label className="flex cursor-pointer items-center gap-3 px-3 py-2.5 hover:bg-gray-50">
                <input type="checkbox" checked={picked.has(e.id)} onChange={() => toggle(e.id)} className="h-4 w-4 accent-green-700" />
                <span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-gray-900">{e.name}</span>
                  <span className="block text-xs text-gray-500">{[e.departmentName, e.filialName].filter(Boolean).join(" · ")}</span></span>
              </label>
            </li>
          ))}
        </ul>
        </>}
        <div className="mb-4 rounded-xl border border-gray-200 p-3">
          <p className="mb-2 text-sm font-semibold text-gray-700">Qaçon va qayerda</p>
          <div className="flex flex-wrap items-end gap-3">
            <label className="block w-36 text-xs font-semibold text-gray-600">Kun
              <DayInput className={`${inputClass} mt-1`} value={date} min={minDate} onChange={setDate} aria-label="Imtihon kuni" />
            </label>
            <div className="text-xs font-semibold text-gray-600">Boşlanişi<div className="mt-1"><TimeInput value={from} onChange={setFrom} className={inputClass} ariaLabel="Boşlaniş vaqti" /></div></div>
            <div className="text-xs font-semibold text-gray-600">Tugaşi<div className="mt-1"><TimeInput value={to} onChange={setTo} className={inputClass} ariaLabel="Tugaş vaqti" /></div></div>
          </div>
          <div className="mt-3 flex gap-2" role="radiogroup" aria-label="Imtihon turi">
            {(["online", "offline"] as const).map((m) => (
              <button key={m} type="button" role="radio" aria-checked={mode === m} onClick={() => setMode(m)}
                className={chip(mode === m)}>
                {m === "online" ? "Online (Telegram yoki planşet)" : "Offline (markazda)"}
              </button>
            ))}
          </div>
          {mode === "offline" && (
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              <select className={inputClass} value={filialId} onChange={(e) => setFilialId(e.target.value)} aria-label="Filial">
                <option value="">Filialni tanlang</option>
                {filials.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
              </select>
              <input className={inputClass} value={room} maxLength={40} onChange={(e) => setRoom(e.target.value)} placeholder="Xona, masalan 12" aria-label="Xona" />
            </div>
          )}
          <p className="mt-2 text-xs text-gray-500">Imtihon faqat şu vaqt oralig‘ida oçiq bo‘ladi. Vaqtida kirmagan xodimga past natija kabi jarima yoziladi.</p>
        </div>
        <button type="button" className={primaryButton} disabled={busy || !ready} onClick={() => void submit()}>
          <Send size={16} />Imtihonni tayinlaş{who === "picked" && picked.size > 0 ? ` (${picked.size})` : ""}
        </button>
      </section>

      <section className="rounded-2xl border border-gray-200 bg-white p-4">
        <h2 className="mb-3 text-base font-semibold text-gray-900">Tayinlangan fan imtihonlari</h2>
        <div className="mb-4 rounded-xl border border-gray-200 bg-gray-50/70 p-3">
          <p className="text-xs font-semibold text-gray-600">Xodim imtihonga kiradigan sahifa</p>
          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            <span className="min-w-0 flex-1 truncate rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm font-semibold text-gray-900" title={kioskUrl()}>{kioskUrl()}</span>
            <button type="button" className={secondaryButton} onClick={copyLink}><Copy size={14} />{copied ? "Nusxalandi" : "Nusxalaş"}</button>
            <a href={kioskUrl()} target="_blank" rel="noreferrer" className={secondaryButton}><ExternalLink size={14} />Oçiş</a>
          </div>
          <p className="mt-2 text-xs text-gray-500">Planşet yoki kompyuterda oçiladi. Xodim öz doimiy kodi bilan kiradi, kodni xodim kartasida ham körasiz.</p>
        </div>
        {assignments.length === 0 ? (
          <p className="rounded-xl border border-dashed border-gray-200 px-3 py-10 text-center text-sm text-gray-500">Hali fan imtihoni tayinlanmagan.</p>
        ) : (
          <ul className="divide-y divide-gray-100">
            {assignments.map((a) => {
              const st = stateOf(a);
              return (
                <li key={a.id} className="flex items-center gap-3 py-3">
                  <span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-gray-900">{a.employeeName}</span>
                    <span className="block truncate text-xs text-gray-500">{a.paperTitle} · {a.subject}</span>
                    {a.startsAt && a.endsAt ? (
                      <span className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-gray-600">
                        <span className="inline-flex items-center gap-1"><CalendarClock size={12} />{dm(a.startsAt)}, {hm(a.startsAt)}–{hm(a.endsAt)}</span>
                        {a.place && <span className="inline-flex items-center gap-1"><MapPin size={12} />{a.place}</span>}
                      </span>
                    ) : <span className="block text-xs text-gray-400">{a.createdAt.slice(0, 10)}, vaqt belgilanmagan</span>}</span>
                  <Badge className={st.cls}>{st.label}</Badge>
                  {(a.status === "pending" || a.status === "started") && (
                    <>
                      <button type="button" className={primaryButton} onClick={() => void showCredentials(a)}><KeyRound size={14} />Kodi</button>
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
            <p className="text-sm text-gray-600">Bu xodimning doimiy kodi: <b>{kioskUrl()}</b> sahifasida shu kod va parol bilan kiradi, tayinlangan imtihonni tanlab «Boşlaş» bosadi.</p>
            <button type="button" className={secondaryButton} onClick={() => setCreds(null)}>Yopiş</button>
          </div>
        </Dialog>
      )}
      {device && <StaffExamDevice attemptId={device.attemptId} employeeName={device.name} onClose={() => { setDevice(null); void load(); }} />}
    </div>
  );
}
