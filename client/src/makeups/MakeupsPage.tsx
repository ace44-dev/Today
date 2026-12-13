import { useCallback, useEffect, useState, type FormEvent } from "react";
import { RotateCcw } from "lucide-react";
import { ErrorNote } from "../admin/studentUi";
import { Badge, Dialog, EmptyState, inputClass, money, PageHeader, primaryButton, secondaryButton } from "../admin/ui";
import { getUserRole } from "../services/auth";
import LessonPayCard from "./LessonPayCard";
import {
  assignMakeup, cancelMakeup, completeMakeup, getLessonPay, getMakeups, getSupportTeachers, releaseMakeup,
  saveMakeupSettings, takeMakeup, type LessonPay, type Makeup, type MakeupSettings, type MakeupStatus,
} from "./makeupsApi";

const STATUS: Record<MakeupStatus, { label: string; badge: string }> = {
  open: { label: "Ochiq", badge: "bg-amber-100 text-amber-800" },
  assigned: { label: "Biriktirilgan", badge: "bg-blue-100 text-blue-700" },
  done: { label: "O‘tildi", badge: "bg-green-100 text-green-700" },
  cancelled: { label: "Bekor qilingan", badge: "bg-gray-100 text-gray-600" },
};
const day = (value: string) => { const [year, month, date] = value.slice(0, 10).split("-"); return `${date}.${month}.${year}`; };
const currentPeriod = () => { const now = new Date(); return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`; };

type Mode = "manage" | "support";
type Action =
  | { kind: "assign"; makeup: Makeup }
  | { kind: "complete"; makeup: Makeup }
  | { kind: "take"; makeup: Makeup };

/**
 * Qoldirilgan darslar: o'quvchi darsga kelmagan bo'lsa, dars support teacher tomonidan o'tiladi va pul unga hisoblanadi.
 * `manage` — superadmin/menejer (biriktirish, bekor qilish, to'lov hisoboti); `support` — support teacher (olish, o'tish).
 */
export default function MakeupsPage({ mode }: { mode: Mode }) {
  const role = getUserRole();
  const [items, setItems] = useState<Makeup[]>([]);
  const [status, setStatus] = useState<string>(mode === "support" ? "" : "open");
  const [tab, setTab] = useState<"list" | "pay">("list");
  const [error, setError] = useState("");
  const [action, setAction] = useState<Action | null>(null);

  const load = useCallback(async () => {
    try { setError(""); setItems(await getMakeups(status)); } catch (err) { setError(err instanceof Error ? err.message : "Yuklanmadi."); }
  }, [status]);
  useEffect(() => { void load(); }, [load]);

  const run = async (task: () => Promise<unknown>) => {
    try { setError(""); await task(); await load(); } catch (err) { setError(err instanceof Error ? err.message : "Bajarilmadi."); }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        icon={<RotateCcw size={22} />}
        title="Qoldirilgan darslar"
        description="O‘quvchi darsga kelmasa, bu dars asosiy o‘qituvchiga hisoblanmaydi: uni support teacher o‘tib beradi va dars puli unga beriladi."
      />
      {error && <ErrorNote message={error} />}
      {mode === "support" && <LessonPayCard />}

      {mode === "manage" && (
        <div className="flex flex-wrap gap-2">
          <button type="button" className={tab === "list" ? primaryButton : secondaryButton} onClick={() => setTab("list")}>Darslar</button>
          <button type="button" className={tab === "pay" ? primaryButton : secondaryButton} onClick={() => setTab("pay")}>Dars to‘lovi</button>
        </div>
      )}

      {tab === "pay" && mode === "manage" ? <PayReport canEdit={role === "superadmin"} /> : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            {[["", "Hammasi"], ["open", "Ochiq"], ["assigned", "Biriktirilgan"], ["done", "O‘tilgan"], ["cancelled", "Bekor"]].map(([value, label]) => (
              <button key={value} type="button" className={status === value ? primaryButton : secondaryButton} onClick={() => setStatus(value)}>{label}</button>
            ))}
          </div>
          {items.length === 0 ? (
            <EmptyState icon={<RotateCcw size={22} />} title="Qoldirilgan dars yo‘q" text="O‘quvchi darsga kelmagan deb belgilansa, dars shu yerda paydo bo‘ladi." />
          ) : (
            <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
              <table className="w-full min-w-[900px] text-left text-sm">
                <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
                  <tr><th className="px-4 py-3">Dars sanasi</th><th className="px-4 py-3">O‘quvchi</th><th className="px-4 py-3">Guruh / o‘qituvchi</th><th className="px-4 py-3">Holat</th><th className="px-4 py-3">Support teacher</th><th className="px-4 py-3" /></tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {items.map((item) => (
                    <tr key={item.id}>
                      <td className="px-4 py-3 text-gray-700">{day(item.lessonDate)}<div className="max-w-[200px] truncate text-xs text-gray-400" title={item.lessonTopic}>{item.lessonTopic}</div></td>
                      <td className="px-4 py-3 font-semibold text-gray-900">{item.studentName}{item.absenceNote && <div className="text-xs font-normal text-gray-400">{item.absenceNote}</div>}</td>
                      <td className="px-4 py-3 text-gray-600">{item.groupName}<div className="text-xs text-gray-400">{item.teacherName}</div></td>
                      <td className="px-4 py-3"><Badge className={STATUS[item.status].badge}>{STATUS[item.status].label}</Badge>
                        {item.status === "done" && item.completedAt && <div className="mt-1 text-xs text-gray-400">{day(item.completedAt)}</div>}
                        {item.scheduledDate && item.status === "assigned" && <div className="mt-1 text-xs text-gray-400">Reja: {day(item.scheduledDate)}</div>}</td>
                      <td className="px-4 py-3 text-gray-600">{item.supportTeacherName ?? "—"}{item.status === "done" && item.topic && <div className="text-xs text-gray-400">Mavzu: {item.topic}</div>}</td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex flex-wrap justify-end gap-2">
                          {mode === "support" && item.status === "open" && <button type="button" className={primaryButton} onClick={() => setAction({ kind: "take", makeup: item })}>Olish</button>}
                          {mode === "support" && item.status === "assigned" && (<>
                            <button type="button" className={primaryButton} onClick={() => setAction({ kind: "complete", makeup: item })}>O‘tdim</button>
                            <button type="button" className={secondaryButton} onClick={() => void run(() => releaseMakeup(item.id))}>Qaytarish</button>
                          </>)}
                          {mode === "manage" && (item.status === "open" || item.status === "assigned") && (<>
                            <button type="button" className={secondaryButton} onClick={() => setAction({ kind: "assign", makeup: item })}>{item.status === "open" ? "Biriktirish" : "Almashtirish"}</button>
                            <button type="button" className={secondaryButton} onClick={() => { if (window.confirm("Bu qoldirilgan dars bekor qilinsinmi?")) void run(() => cancelMakeup(item.id)); }}>Bekor</button>
                          </>)}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {action?.kind === "take" && <TakeDialog makeup={action.makeup} onClose={() => setAction(null)} onDone={() => { setAction(null); void load(); }} />}
      {action?.kind === "complete" && <CompleteDialog makeup={action.makeup} onClose={() => setAction(null)} onDone={() => { setAction(null); void load(); }} />}
      {action?.kind === "assign" && <AssignDialog makeup={action.makeup} onClose={() => setAction(null)} onDone={() => { setAction(null); void load(); }} />}
    </div>
  );
}

function useSubmit(onDone: () => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const submit = async (task: () => Promise<unknown>) => {
    setBusy(true); setError("");
    try { await task(); onDone(); } catch (err) { setError(err instanceof Error ? err.message : "Bajarilmadi."); setBusy(false); }
  };
  return { busy, error, setError, submit };
}

function Info({ makeup }: { makeup: Makeup }) {
  return <p className="text-sm text-gray-600"><b>{makeup.studentName}</b> · {makeup.groupName} · {day(makeup.lessonDate)} · {makeup.lessonTopic}</p>;
}

function TakeDialog({ makeup, onClose, onDone }: { makeup: Makeup; onClose: () => void; onDone: () => void }) {
  const [date, setDate] = useState("");
  const { busy, error, submit } = useSubmit(onDone);
  return (
    <Dialog title="Darsni o‘zimga olish" description="Dars puli sizga hisoblanadi." onClose={onClose} onSubmit={(event: FormEvent) => { event.preventDefault(); void submit(() => takeMakeup(makeup.id, date || undefined)); }}>
      <Info makeup={makeup} />
      <label className="block"><span className="mb-1 block text-sm font-semibold text-gray-700">Qachon o‘tasiz (ixtiyoriy)</span><input type="date" value={date} onChange={(event) => setDate(event.target.value)} className={inputClass} /></label>
      {error && <ErrorNote message={error} />}
      <div className="flex justify-end gap-2"><button type="button" className={secondaryButton} onClick={onClose}>Bekor</button><button type="submit" disabled={busy} className={primaryButton}>Olish</button></div>
    </Dialog>
  );
}

function CompleteDialog({ makeup, onClose, onDone }: { makeup: Makeup; onClose: () => void; onDone: () => void }) {
  const [topic, setTopic] = useState(makeup.lessonTopic);
  const [note, setNote] = useState("");
  const { busy, error, setError, submit } = useSubmit(onDone);
  return (
    <Dialog title="Dars o‘tildi" description="Tasdiqlangach dars puli sizga hisoblanadi." onClose={onClose}
      onSubmit={(event: FormEvent) => { event.preventDefault(); if (!topic.trim()) return setError("Dars mavzusini yozing."); void submit(() => completeMakeup(makeup.id, topic, note)); }}>
      <Info makeup={makeup} />
      <label className="block"><span className="mb-1 block text-sm font-semibold text-gray-700">O‘tilgan mavzu</span><input value={topic} maxLength={240} onChange={(event) => setTopic(event.target.value)} className={inputClass} /></label>
      <label className="block"><span className="mb-1 block text-sm font-semibold text-gray-700">Izoh (ixtiyoriy)</span><textarea value={note} maxLength={1000} rows={3} onChange={(event) => setNote(event.target.value)} className={`${inputClass} h-auto py-2`} /></label>
      {error && <ErrorNote message={error} />}
      <div className="flex justify-end gap-2"><button type="button" className={secondaryButton} onClick={onClose}>Bekor</button><button type="submit" disabled={busy} className={primaryButton}>Dars o‘tildi</button></div>
    </Dialog>
  );
}

function AssignDialog({ makeup, onClose, onDone }: { makeup: Makeup; onClose: () => void; onDone: () => void }) {
  const [teachers, setTeachers] = useState<{ id: number; fullName: string }[]>([]);
  const [teacherId, setTeacherId] = useState(String(makeup.supportTeacherId ?? ""));
  const [date, setDate] = useState(makeup.scheduledDate ?? "");
  const { busy, error, setError, submit } = useSubmit(onDone);
  useEffect(() => { getSupportTeachers().then(setTeachers).catch((err) => setError(err instanceof Error ? err.message : "Yuklanmadi.")); }, [setError]);
  return (
    <Dialog title="Support teacherga biriktirish" onClose={onClose}
      onSubmit={(event: FormEvent) => { event.preventDefault(); if (!teacherId) return setError("Support teacherni tanlang."); void submit(() => assignMakeup(makeup.id, Number(teacherId), date || undefined)); }}>
      <Info makeup={makeup} />
      <label className="block"><span className="mb-1 block text-sm font-semibold text-gray-700">Support teacher</span>
        <select value={teacherId} onChange={(event) => setTeacherId(event.target.value)} className={inputClass}>
          <option value="">Tanlang…</option>{teachers.map((teacher) => <option key={teacher.id} value={teacher.id}>{teacher.fullName}</option>)}
        </select>
        {teachers.length === 0 && <span className="mt-1 block text-xs text-gray-500">Support teacher yo‘q: “Foydalanuvchilar” bo‘limida shu rolli xodim yarating.</span>}
      </label>
      <label className="block"><span className="mb-1 block text-sm font-semibold text-gray-700">Reja sanasi (ixtiyoriy)</span><input type="date" value={date} onChange={(event) => setDate(event.target.value)} className={inputClass} /></label>
      {error && <ErrorNote message={error} />}
      <div className="flex justify-end gap-2"><button type="button" className={secondaryButton} onClick={onClose}>Bekor</button><button type="submit" disabled={busy} className={primaryButton}>Saqlash</button></div>
    </Dialog>
  );
}

function PayReport({ canEdit }: { canEdit: boolean }) {
  const [period, setPeriod] = useState(currentPeriod());
  const [data, setData] = useState<LessonPay | null>(null);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(false);

  const load = useCallback(async () => {
    try { setError(""); setData(await getLessonPay(period)); } catch (err) { setError(err instanceof Error ? err.message : "Yuklanmadi."); }
  }, [period]);
  useEffect(() => { void load(); }, [load]);

  return (
    <div className="space-y-4">
      {error && <ErrorNote message={error} />}
      <div className="flex flex-wrap items-center gap-3">
        <input type="month" value={period} max={currentPeriod()} onChange={(event) => event.target.value && setPeriod(event.target.value)} className={`${inputClass} w-44`} aria-label="Davr" />
        {data && <span className="text-sm text-gray-600">Stavka: o‘qituvchi {money(data.settings.teacherRate)} · support teacher {money(data.settings.supportRate)} · qoldirilgan darslar {day(data.settings.makeupFrom)} dan</span>}
        {canEdit && <button type="button" className={secondaryButton} onClick={() => setEditing(true)}>Stavkalar</button>}
      </div>
      {data && (
        <>
          <PayTable title="O‘qituvchilar (o‘quvchi qatnashgan darslar)" head={["O‘qituvchi", "O‘tgan", "Kelmagan (hisoblanmaydi)", "Summa"]}
            rows={data.teachers.map((row) => [row.fullName, row.paid, row.unpaid, money(row.amount)])} />
          <PayTable title="Support teacherlar (o‘tib bergan qoldirilgan darslar)" head={["Support teacher", "O‘tgan darslar", "Summa"]}
            rows={data.supports.map((row) => [row.fullName, row.done, money(row.amount)])} />
        </>
      )}
      {editing && data && <RatesDialog settings={data.settings} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); void load(); }} />}
    </div>
  );
}

function PayTable({ title, head, rows }: { title: string; head: string[]; rows: (string | number)[][] }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
      <div className="border-b border-gray-100 px-4 py-3 text-sm font-bold text-gray-900">{title}</div>
      {rows.length === 0 ? <p className="px-4 py-4 text-sm text-gray-500">Bu oyda ma’lumot yo‘q.</p> : (
        <table className="w-full text-left text-sm">
          <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500"><tr>{head.map((label) => <th key={label} className="px-4 py-2.5">{label}</th>)}</tr></thead>
          <tbody className="divide-y divide-gray-100">{rows.map((row, index) => <tr key={index}>{row.map((cell, i) => <td key={i} className={`px-4 py-2.5 ${i === 0 ? "font-semibold text-gray-900" : "text-gray-700"}`}>{cell}</td>)}</tr>)}</tbody>
        </table>
      )}
    </div>
  );
}

function RatesDialog({ settings, onClose, onSaved }: { settings: MakeupSettings; onClose: () => void; onSaved: () => void }) {
  const [teacherRate, setTeacherRate] = useState(String(settings.teacherRate));
  const [supportRate, setSupportRate] = useState(String(settings.supportRate));
  const [makeupFrom, setMakeupFrom] = useState(settings.makeupFrom);
  const { busy, error, setError, submit } = useSubmit(onSaved);
  const number = (label: string, value: string, set: (value: string) => void) => (
    <label className="block"><span className="mb-1 block text-sm font-semibold text-gray-700">{label}</span><input type="number" min={0} step={1} value={value} onChange={(event) => set(event.target.value)} className={inputClass} /></label>
  );
  return (
    <Dialog title="Dars stavkalari" description="Stavka — bitta o‘quvchining bitta darsi uchun (so‘m)." onClose={onClose}
      onSubmit={(event: FormEvent) => {
        event.preventDefault();
        const [teacher, support] = [teacherRate, supportRate].map(Number);
        if (![teacher, support].every((value) => Number.isInteger(value) && value >= 0)) return setError("Stavkalar butun va manfiy bo‘lmagan son bo‘lsin.");
        void submit(() => saveMakeupSettings({ teacherRate: teacher, supportRate: support, makeupFrom }));
      }}>
      <div className="grid grid-cols-2 gap-3">{number("O‘qituvchi (so‘m)", teacherRate, setTeacherRate)}{number("Support teacher (so‘m)", supportRate, setSupportRate)}</div>
      <label className="block"><span className="mb-1 block text-sm font-semibold text-gray-700">Qoldirilgan darslar hisobi shu sanadan boshlanadi</span><input type="date" value={makeupFrom} onChange={(event) => setMakeupFrom(event.target.value)} className={inputClass} /></label>
      {error && <ErrorNote message={error} />}
      <div className="flex justify-end gap-2"><button type="button" className={secondaryButton} onClick={onClose}>Bekor</button><button type="submit" disabled={busy} className={primaryButton}>Saqlash</button></div>
    </Dialog>
  );
}
