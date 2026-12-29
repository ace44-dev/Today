import { useCallback, useEffect, useMemo, useState } from "react";
import { CalendarClock, ClipboardCheck, MapPin, Search, Send, X } from "lucide-react";
import {
  cancelGuideExam, createGuideExam, getGuideExam, getHrStructure, listAssignableEmployees, listGuideExamTopics, listGuideExams,
  type AssignableEmployee, type GuideExamDetail, type GuideExamRow, type GuideExamTopic, type HrDepartment,
} from "../services/hrApi";
import { getMyFilials, type FilialLite } from "../services/filialApi";
import DayInput from "../components/DayInput";
import TimeInput from "../components/TimeInput";
import { ErrorNote } from "./studentUi";
import { Badge, Dialog, EmptyState, inputClass, primaryButton, secondaryButton } from "./ui";

const chip = (on: boolean) => `rounded-full border px-3.5 py-1.5 text-sm font-semibold transition-colors ${on ? "border-gray-900 bg-gray-900 text-white" : "border-gray-200 bg-white text-gray-700 hover:bg-gray-50"}`;
const tomorrow = () => new Date(Date.now() + 29 * 3600_000).toISOString().slice(0, 10);
const hm = (iso: string) => new Date(iso).toLocaleTimeString("ru-RU", { timeZone: "Asia/Tashkent", hour: "2-digit", minute: "2-digit", hour12: false });
const dmy = (iso: string) => new Date(iso).toLocaleDateString("ru-RU", { timeZone: "Asia/Tashkent", day: "2-digit", month: "2-digit", year: "numeric" });
const whenOf = (e: { startsAt: string; endsAt: string }) => `${dmy(e.startsAt)}, ${hm(e.startsAt)}–${hm(e.endsAt)}`;
const durationOf = (min: number | null) => (min ? `${min} daqiqa` : "oraliq tugaguncha");
const placeOf = (e: GuideExamRow) => (e.mode === "online" ? "Onlayn" : `Markazda: ${e.filialName ?? "filial"}${e.room ? `, ${/^\d+$/.test(e.room) ? `${e.room}-xona` : e.room}` : ""}`);

/** Yo'riqnoma bo'yicha imtihonlar: ro'yxat, natijalar va yangi imtihon. */
export default function HrGuideExams({ creating, onCloseCreate }: { creating: boolean; onCloseCreate: () => void }) {
  const [items, setItems] = useState<GuideExamRow[] | null>(null);
  const [error, setError] = useState("");
  const [openId, setOpenId] = useState<number | null>(null);
  const [note, setNote] = useState("");

  const load = useCallback(() => listGuideExams().then((r) => { setItems(r); setError(""); }).catch((e: Error) => setError(e.message)), []);
  useEffect(() => { void load(); }, [load]);

  return (
    <div className="space-y-4">
      <ErrorNote message={error} />
      {note && <p className="rounded-xl bg-green-50 px-3 py-2 text-sm text-green-700">{note}</p>}
      {items === null ? <p className="py-10 text-center text-sm text-gray-500">Yuklanmoqda…</p>
        : items.length === 0 ? (
          <div className="rounded-2xl border border-gray-200 bg-white">
            <EmptyState icon={<ClipboardCheck size={34} />} title="Hali imtihon yöq"
              text="«Imtihon olish» ni bosing: yo‘riqnoma mavzularini tanlaysiz, kimga va qaçonligini belgilaysiz. Savollar dars testlaridan olinadi." />
          </div>
        ) : (
          <ul className="divide-y divide-gray-100 overflow-hidden rounded-2xl border border-gray-200 bg-white">
            {items.map((e) => {
              const waiting = e.total - e.done - e.missed;
              return (
                <li key={e.id}>
                  <button type="button" onClick={() => setOpenId(e.id)} className="flex w-full flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 text-left hover:bg-gray-50">
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold text-gray-900">{e.title}</span>
                      <span className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-gray-600">
                        <span className="inline-flex items-center gap-1"><CalendarClock size={12} />Boşlaş: {whenOf(e)} · {durationOf(e.durationMin)}</span>
                        <span className="inline-flex items-center gap-1"><MapPin size={12} />{placeOf(e)}</span>
                        <span>{e.questionCount} ta savol · ötiş {e.passPercent} %</span>
                      </span>
                    </span>
                    <span className="flex flex-wrap gap-1.5 text-xs">
                      <Badge className="bg-gray-100 text-gray-700">{e.total} xodim</Badge>
                      {e.passed > 0 && <Badge className="bg-green-50 text-green-700">Ötdi: {e.passed}</Badge>}
                      {e.done - e.passed > 0 && <Badge className="bg-red-50 text-red-700">Ötolmadi: {e.done - e.passed}</Badge>}
                      {e.missed > 0 && <Badge className="bg-red-50 text-red-700">Kirmadi: {e.missed}</Badge>}
                      {waiting > 0 && <Badge className="bg-amber-50 text-amber-700">Kutilmoqda: {waiting}</Badge>}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      {openId !== null && <ExamDetail id={openId} onClose={() => setOpenId(null)} onChanged={() => void load()} />}
      {creating && <CreateExam onClose={onCloseCreate} onCreated={(text) => { onCloseCreate(); setNote(text); void load(); }} />}
    </div>
  );
}

const STATUS: Record<string, { label: string; cls: string }> = {
  pending: { label: "Hali boşlamagan", cls: "bg-amber-50 text-amber-700" },
  started: { label: "Topşirmoqda", cls: "bg-blue-50 text-blue-700" },
  missed: { label: "Kirmadi", cls: "bg-red-50 text-red-700" },
};

function ExamDetail({ id, onClose, onChanged }: { id: number; onClose: () => void; onChanged: () => void }) {
  const [data, setData] = useState<GuideExamDetail | null>(null);
  const [error, setError] = useState("");
  useEffect(() => { getGuideExam(id).then(setData).catch((e: Error) => setError(e.message)); }, [id]);
  const pending = data?.people.filter((p) => p.status === "pending").length ?? 0;
  const cancel = async () => {
    if (!window.confirm(`Hali boşlamagan ${pending} ta xodim uçun imtihon bekor qilinsinmi? Ularga jarima yozilmaydi.`)) return;
    try { await cancelGuideExam(id); onChanged(); onClose(); } catch (e) { setError((e as Error).message); }
  };
  return (
    <Dialog title={data?.title ?? "Imtihon"} description={data ? `Ötiş foizi ${data.passPercent} %` : undefined} onClose={onClose} wide>
      <ErrorNote message={error} />
      {!data ? <p className="py-8 text-center text-sm text-gray-500">Yuklanmoqda…</p> : (
        <div className="space-y-4">
          <div>
            <p className="mb-1.5 text-sm font-semibold text-gray-700">Mavzular</p>
            <ul className="space-y-1 text-sm text-gray-700">
              {data.plan.map((p) => <li key={p.lessonId} className="flex justify-between gap-3"><span>{p.title}</span><span className="shrink-0 text-gray-500">{p.count} ta savol</span></li>)}
            </ul>
          </div>
          <div className="overflow-x-auto rounded-xl border border-gray-200">
            <table className="w-full min-w-[520px] text-sm">
              <thead className="bg-gray-50 text-left text-xs font-semibold text-gray-500">
                <tr><th className="px-3 py-2">Xodim</th><th className="px-3 py-2">Lavozim</th><th className="px-3 py-2">Natija</th></tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {data.people.map((p) => (
                  <tr key={p.id}>
                    <td className="px-3 py-2"><span className="font-semibold text-gray-900">{p.name}</span>{p.filialName && <span className="block text-xs text-gray-500">{p.filialName}</span>}</td>
                    <td className="px-3 py-2 text-gray-600">{p.positionName ?? "—"}</td>
                    <td className="px-3 py-2">
                      {p.status === "done"
                        ? <Badge className={p.passed ? "bg-green-50 text-green-700" : "bg-red-50 text-red-700"}>{p.correct ?? 0} / {p.total ?? 0} · {p.percent ?? 0} % · {p.passed ? "Ötdi" : "Ötolmadi"}</Badge>
                        : <Badge className={STATUS[p.status]?.cls ?? ""}>{STATUS[p.status]?.label ?? p.status}</Badge>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex flex-wrap justify-end gap-2">
            {pending > 0 && <button type="button" className={`${secondaryButton} !text-red-600`} onClick={() => void cancel()}><X size={15} />Boşlamaganlar uçun bekor qiliş</button>}
            <button type="button" className={secondaryButton} onClick={onClose}>Yopiş</button>
          </div>
        </div>
      )}
    </Dialog>
  );
}

function CreateExam({ onClose, onCreated }: { onClose: () => void; onCreated: (text: string) => void }) {
  const [topics, setTopics] = useState<GuideExamTopic[] | null>(null);
  const [structure, setStructure] = useState<HrDepartment[]>([]);
  const [filials, setFilials] = useState<FilialLite[]>([]);
  const [counts, setCounts] = useState<Record<number, string>>({});
  const [positions, setPositions] = useState<Set<number>>(new Set());
  const [picked, setPicked] = useState<Map<number, string>>(new Map());
  const [search, setSearch] = useState("");
  const [found, setFound] = useState<AssignableEmployee[]>([]);
  const [date, setDate] = useState(tomorrow);
  const [minDate] = useState(() => new Date(Date.now() + 5 * 3600_000).toISOString().slice(0, 10));
  const [from, setFrom] = useState("10:00");
  const [to, setTo] = useState("11:00");
  const [mode, setMode] = useState<"online" | "offline">("online");
  const [filialId, setFilialId] = useState("");
  const [room, setRoom] = useState("");
  const [passPercent, setPassPercent] = useState("70");
  const [duration, setDuration] = useState("30");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    listGuideExamTopics().then(setTopics).catch((e: Error) => { setTopics([]); setError(e.message); });
    getHrStructure().then(setStructure).catch(() => setStructure([]));
    getMyFilials().then((f) => { setFilials(f); if (f.length === 1) setFilialId(String(f[0].id)); }).catch(() => undefined);
  }, []);
  useEffect(() => {
    if (!search.trim()) { setFound([]); return; }
    const timer = window.setTimeout(() => { listAssignableEmployees(search).then(setFound).catch(() => setFound([])); }, 250);
    return () => window.clearTimeout(timer);
  }, [search]);

  const groups = useMemo(() => {
    const map = new Map<number, { title: string; items: GuideExamTopic[] }>();
    for (const t of topics ?? []) {
      const g = map.get(t.guideId) ?? { title: t.guideTitle, items: [] };
      g.items.push(t); map.set(t.guideId, g);
    }
    return [...map.values()];
  }, [topics]);
  const plan = (topics ?? []).map((t) => ({ lessonId: t.lessonId, count: Number(counts[t.lessonId] || 0), available: t.available })).filter((p) => p.count > 0);
  const over = plan.find((p) => p.count > p.available);
  const questions = plan.reduce((s, p) => s + p.count, 0);
  const pass = Number(passPercent);
  const minutes = Number(duration);
  const ready = plan.length > 0 && !over && (positions.size > 0 || picked.size > 0) && Boolean(date && from && to)
    && (mode === "online" || Boolean(filialId)) && pass >= 1 && pass <= 100 && minutes >= 1 && minutes <= 600;

  const toggleTopic = (t: GuideExamTopic) => setCounts((c) => ({ ...c, [t.lessonId]: c[t.lessonId] ? "" : String(Math.min(t.available, 5)) }));
  const togglePosition = (id: number) => setPositions((prev) => { const next = new Set(prev); if (next.has(id)) next.delete(id); else next.add(id); return next; });

  const submit = async () => {
    if (!ready) return;
    setBusy(true); setError("");
    try {
      const r = await createGuideExam({
        plan: plan.map(({ lessonId, count }) => ({ lessonId, count })), positionIds: [...positions], employeeIds: [...picked.keys()],
        passPercent: pass, durationMin: minutes,
        schedule: { date, from, to, mode, filialId: mode === "offline" ? Number(filialId) : null, room: mode === "offline" ? room.trim() || null : null },
      });
      onCreated(`«${r.title}» imtihoni ${r.employees} ta xodimga belgilandi. Ularga Telegram orqali xabar bordi.`);
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };

  return (
    <Dialog title="Imtihon olish" description="Yo‘riqnoma mavzularini tanlang. Savollar shu darslarning testlaridan tasodifiy olinadi, har xodimga har xil tüşadi." onClose={onClose} wide>
      <div className="space-y-5">
        <ErrorNote message={error} />
        <section>
          <p className="mb-2 text-sm font-semibold text-gray-700">1. Mavzular va savol soni</p>
          {topics === null ? <p className="text-sm text-gray-500">Yuklanmoqda…</p>
            : groups.length === 0 ? <p className="rounded-xl border border-dashed border-gray-200 px-3 py-6 text-center text-sm text-gray-500">Testi bor nashr qilingan dars yöq. Avval yo‘riqnoma darslariga test qöşing.</p>
            : (
              <div className="max-h-72 space-y-3 overflow-y-auto rounded-xl border border-gray-200 p-3">
                {groups.map((g) => (
                  <div key={g.title}>
                    <p className="mb-1 text-xs font-semibold text-gray-500">{g.title}</p>
                    <ul className="space-y-1">
                      {g.items.map((t) => {
                        const n = Number(counts[t.lessonId] || 0);
                        return (
                          <li key={t.lessonId} className="flex items-center gap-3">
                            <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 py-1">
                              <input type="checkbox" checked={n > 0} onChange={() => toggleTopic(t)} className="h-4 w-4 accent-green-700" />
                              <span className="min-w-0 flex-1 text-sm text-gray-900">{t.title}<span className="ml-2 text-xs text-gray-500">{t.available} ta savol bor</span></span>
                            </label>
                            <input aria-label={`${t.title}: savol soni`} inputMode="numeric" placeholder="0" value={counts[t.lessonId] ?? ""}
                              onChange={(e) => setCounts((c) => ({ ...c, [t.lessonId]: e.target.value.replace(/\D/g, "").slice(0, 3) }))}
                              className={`${inputClass} !w-20 ${n > t.available ? "border-red-400" : ""}`} />
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          <p className={`mt-1.5 text-xs ${over ? "text-red-600" : "text-gray-500"}`}>{over ? "Mavzudagi savoldan köp yozilgan." : `Jami ${questions} ta savol.`}</p>
        </section>

        <section>
          <p className="mb-2 text-sm font-semibold text-gray-700">2. Kimga</p>
          <div className="flex flex-wrap gap-2">
            {structure.flatMap((d) => d.positions).map((p) => (
              <button key={p.id} type="button" aria-pressed={positions.has(p.id)} onClick={() => togglePosition(p.id)} className={chip(positions.has(p.id))}>{p.name}</button>
            ))}
          </div>
          <div className="relative mt-3">
            <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input className={`${inputClass} pl-9`} placeholder="Yoki xodimni ismi böyiça qöşiş" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Xodimni qidiriş" />
          </div>
          {found.length > 0 && (
            <ul className="mt-1 max-h-40 divide-y divide-gray-100 overflow-y-auto rounded-xl border border-gray-200">
              {found.map((e) => (
                <li key={e.id}><button type="button" className="w-full px-3 py-2 text-left text-sm hover:bg-gray-50"
                  onClick={() => { setPicked((m) => new Map(m).set(e.id, e.name)); setSearch(""); }}>
                  <span className="font-semibold text-gray-900">{e.name}</span><span className="ml-2 text-xs text-gray-500">{[e.departmentName, e.filialName].filter(Boolean).join(" · ")}</span>
                </button></li>
              ))}
            </ul>
          )}
          {picked.size > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {[...picked].map(([id, name]) => (
                <span key={id} className="inline-flex items-center gap-1 rounded-full bg-gray-100 px-3 py-1 text-sm text-gray-800">{name}
                  <button type="button" aria-label={`${name} ni olib taşlaş`} onClick={() => setPicked((m) => { const next = new Map(m); next.delete(id); return next; })}><X size={13} /></button>
                </span>
              ))}
            </div>
          )}
          <p className="mt-1.5 text-xs text-gray-500">Tanlangan lavozimdagi hamma faol va sinovdagi xodim, yana alohida qöşilganlar.</p>
        </section>

        <section>
          <p className="mb-2 text-sm font-semibold text-gray-700">3. Qaçon va qayerda</p>
          <div className="flex flex-wrap items-end gap-3">
            <label className="block w-36 text-xs font-semibold text-gray-600">Kun
              <DayInput className={`${inputClass} mt-1`} value={date} min={minDate} onChange={setDate} aria-label="Imtihon kuni" />
            </label>
            <div className="text-xs font-semibold text-gray-600">Boşlaş mumkin: dan<div className="mt-1"><TimeInput value={from} onChange={setFrom} className={inputClass} ariaLabel="Boşlaş mumkin: dan" /></div></div>
            <div className="text-xs font-semibold text-gray-600">gaça<div className="mt-1"><TimeInput value={to} onChange={setTo} className={inputClass} ariaLabel="Boşlaş mumkin: gaça" /></div></div>
            <label className="block w-36 text-xs font-semibold text-gray-600">Har xodimga, daqiqa
              <input className={`${inputClass} mt-1`} inputMode="numeric" value={duration} onChange={(e) => setDuration(e.target.value.replace(/\D/g, "").slice(0, 3))} aria-label="Har xodimga vaqt, daqiqa" />
            </label>
          </div>
          <p className="mt-2 text-xs text-gray-500">Hamma bir vaqtda boşlay olmaydi: xodim {from}–{to} oralig‘ida istalgan paytda boşlaydi va boşlagan paytidan {minutes > 0 ? minutes : "…"} daqiqa oladi. {to} gaça boşlamagan xodim «kirmadi» hisoblanadi.</p>
          <div className="mt-3 flex gap-2" role="radiogroup" aria-label="Qayerda">
            {(["online", "offline"] as const).map((m) => (
              <button key={m} type="button" role="radio" aria-checked={mode === m} onClick={() => setMode(m)} className={chip(mode === m)}>{m === "online" ? "Onlayn" : "Markazda"}</button>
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
          <p className="mt-2 text-xs text-gray-500">{mode === "online" ? "Xodim istalgan joydan HR botida topşiradi." : "Xodim öz telefonida HR botida topşiradi, lekin faqat filial ichida: joylaşuv tekşiriladi."}</p>
        </section>

        <section>
          <label className="block w-32 text-xs font-semibold text-gray-600">Ötiş foizi
            <input className={`${inputClass} mt-1`} inputMode="numeric" value={passPercent} onChange={(e) => setPassPercent(e.target.value.replace(/\D/g, "").slice(0, 3))} />
          </label>
        </section>
        <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800">Ötiş foizidan past natija olgan yoki vaqtida kirmagan xodimga Yoshulli belgilagan jarima oylikdan ushlanadi.</p>

        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className={secondaryButton} onClick={onClose}>Bekor qiliş</button>
          <button type="button" className={primaryButton} disabled={busy || !ready} onClick={() => void submit()}><Send size={16} />{busy ? "Yuborilmoqda…" : "Imtihonni boşlaş"}</button>
        </div>
      </div>
    </Dialog>
  );
}
