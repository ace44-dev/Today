import { useCallback, useEffect, useState, type FormEvent } from "react";
import { RotateCcw } from "lucide-react";
import { ErrorNote } from "../admin/studentUi";
import { Badge, Dialog, EmptyState, inputClass, PageHeader, primaryButton, secondaryButton } from "../admin/ui";
import { getUserRole } from "../services/auth";
import {
  assignMakeup, cancelMakeup, completeMakeup, getLessonPay, getMakeups, getSupportTeachers, releaseMakeup,
  saveMakeupSettings, takeMakeup, type LessonPay, type Makeup, type MakeupSettings, type MakeupStatus,
} from "./makeupsApi";

const STATUS: Record<MakeupStatus, { label: string; badge: string }> = {
  open: { label: "Oçiq", badge: "bg-amber-100 text-amber-800" },
  assigned: { label: "Biriktirilgan", badge: "bg-blue-100 text-blue-700" },
  done: { label: "Ötildi", badge: "bg-green-100 text-green-700" },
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
        description="Öquvçi darsga kelmasa, bu dars asosiy öqituvçiga hisoblanmaydi: uni support teacher ötib beradi va şu darsning puli (kurs narxi ÷ 12,5 × öquvçi foizi) unga yoziladi."
      />
      {error && <ErrorNote message={error} />}

      {mode === "manage" && (
        <div className="flex flex-wrap gap-2">
          <button type="button" className={tab === "list" ? primaryButton : secondaryButton} onClick={() => setTab("list")}>Darslar</button>
          <button type="button" className={tab === "pay" ? primaryButton : secondaryButton} onClick={() => setTab("pay")}>Dars tölovi qanday hisoblanadi</button>
        </div>
      )}

      {tab === "pay" && mode === "manage" ? <PayReport canEdit={role === "superadmin"} /> : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            {[["", "Hammasi"], ["open", "Oçiq"], ["assigned", "Biriktirilgan"], ["done", "Ötilgan"], ["cancelled", "Bekor"]].map(([value, label]) => (
              <button key={value} type="button" className={status === value ? primaryButton : secondaryButton} onClick={() => setStatus(value)}>{label}</button>
            ))}
          </div>
          {items.length === 0 ? (
            <EmptyState icon={<RotateCcw size={22} />} title="Qoldirilgan dars yöq" text="Öquvçi darsga kelmagan deb belgilansa, dars şu yerda paydo böladi." />
          ) : (
            <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
              <table className="w-full min-w-[900px] text-left text-sm">
                <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
                  <tr><th className="px-4 py-3">Dars sanasi</th><th className="px-4 py-3">Öquvçi</th><th className="px-4 py-3">Guruh / öqituvçi</th><th className="px-4 py-3">Holat</th><th className="px-4 py-3">Support teacher</th><th className="px-4 py-3" /></tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {items.map((item) => (
                    <tr key={item.id}>
                      <td className="px-4 py-3 text-gray-700">{day(item.lessonDate)}<div className="max-w-[200px] truncate text-xs text-gray-400" title={item.lessonTopic}>{item.lessonTopic}</div></td>
                      <td className="px-4 py-3 font-semibold text-gray-900">{item.studentName}{item.kind === "retake" ? <div className="text-xs font-normal text-violet-700">Mavzu qayta ötiladi: {item.topic}{item.assignee === "teacher" ? " · öqituvçida" : ""}</div> : item.absenceNote && <div className="text-xs font-normal text-gray-400">{item.absenceNote}</div>}</td>
                      <td className="px-4 py-3 text-gray-600">{item.groupName}<div className="text-xs text-gray-400">{item.teacherName}</div></td>
                      <td className="px-4 py-3"><Badge className={STATUS[item.status].badge}>{STATUS[item.status].label}</Badge>
                        {item.status === "done" && item.completedAt && <div className="mt-1 text-xs text-gray-400">{day(item.completedAt)}</div>}
                        {item.scheduledDate && item.status === "assigned" && <div className="mt-1 text-xs text-gray-400">Reja: {day(item.scheduledDate)}</div>}</td>
                      <td className="px-4 py-3 text-gray-600">{item.supportTeacherName ?? "—"}{item.status === "done" && item.topic && <div className="text-xs text-gray-400">Mavzu: {item.topic}</div>}</td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex flex-wrap justify-end gap-2">
                          {mode === "support" && item.status === "open" && <button type="button" className={primaryButton} onClick={() => setAction({ kind: "take", makeup: item })}>Oliş</button>}
                          {mode === "support" && item.status === "assigned" && (<>
                            <button type="button" className={primaryButton} onClick={() => setAction({ kind: "complete", makeup: item })}>Ötdim</button>
                            <button type="button" className={secondaryButton} onClick={() => void run(() => releaseMakeup(item.id))}>Qaytariş</button>
                          </>)}
                          {mode === "manage" && (item.status === "open" || item.status === "assigned") && (<>
                            <button type="button" className={secondaryButton} onClick={() => setAction({ kind: "assign", makeup: item })}>{item.status === "open" ? "Biriktiriş" : "Almaştiriş"}</button>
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
    <Dialog title="Darsni özimga oliş" description="Dars puli sizga hisoblanadi." onClose={onClose} onSubmit={(event: FormEvent) => { event.preventDefault(); void submit(() => takeMakeup(makeup.id, date || undefined)); }}>
      <Info makeup={makeup} />
      <label className="block"><span className="mb-1 block text-sm font-semibold text-gray-700">Qaçon ötasiz (ixtiyoriy)</span><input type="date" value={date} onChange={(event) => setDate(event.target.value)} className={inputClass} /></label>
      {error && <ErrorNote message={error} />}
      <div className="flex justify-end gap-2"><button type="button" className={secondaryButton} onClick={onClose}>Bekor</button><button type="submit" disabled={busy} className={primaryButton}>Oliş</button></div>
    </Dialog>
  );
}

function CompleteDialog({ makeup, onClose, onDone }: { makeup: Makeup; onClose: () => void; onDone: () => void }) {
  const [topic, setTopic] = useState(makeup.lessonTopic);
  const [note, setNote] = useState("");
  const { busy, error, setError, submit } = useSubmit(onDone);
  return (
    <Dialog title="Dars ötildi" description="Tasdiqlangaç dars puli sizga hisoblanadi." onClose={onClose}
      onSubmit={(event: FormEvent) => { event.preventDefault(); if (!topic.trim()) return setError("Dars mavzusini yozing."); void submit(() => completeMakeup(makeup.id, topic, note)); }}>
      <Info makeup={makeup} />
      <label className="block"><span className="mb-1 block text-sm font-semibold text-gray-700">Ötilgan mavzu</span><input value={topic} maxLength={240} onChange={(event) => setTopic(event.target.value)} className={inputClass} /></label>
      <label className="block"><span className="mb-1 block text-sm font-semibold text-gray-700">Izoh (ixtiyoriy)</span><textarea value={note} maxLength={1000} rows={3} onChange={(event) => setNote(event.target.value)} className={`${inputClass} h-auto py-2`} /></label>
      {error && <ErrorNote message={error} />}
      <div className="flex justify-end gap-2"><button type="button" className={secondaryButton} onClick={onClose}>Bekor</button><button type="submit" disabled={busy} className={primaryButton}>Dars ötildi</button></div>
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
    <Dialog title="Support teacherga biriktiriş" onClose={onClose}
      onSubmit={(event: FormEvent) => { event.preventDefault(); if (!teacherId) return setError("Support teacherni tanlang."); void submit(() => assignMakeup(makeup.id, Number(teacherId), date || undefined)); }}>
      <Info makeup={makeup} />
      <label className="block"><span className="mb-1 block text-sm font-semibold text-gray-700">Support teacher</span>
        <select value={teacherId} onChange={(event) => setTeacherId(event.target.value)} className={inputClass}>
          <option value="">Tanlang…</option>{teachers.map((teacher) => <option key={teacher.id} value={teacher.id}>{teacher.fullName}</option>)}
        </select>
        {teachers.length === 0 && <span className="mt-1 block text-xs text-gray-500">Support teacher yöq: “Foydalanuvçilar” bölimida şu rolli xodim yarating.</span>}
      </label>
      <label className="block"><span className="mb-1 block text-sm font-semibold text-gray-700">Reja sanasi (ixtiyoriy)</span><input type="date" value={date} onChange={(event) => setDate(event.target.value)} className={inputClass} /></label>
      {error && <ErrorNote message={error} />}
      <div className="flex justify-end gap-2"><button type="button" className={secondaryButton} onClick={onClose}>Bekor</button><button type="submit" disabled={busy} className={primaryButton}>Saqlaş</button></div>
    </Dialog>
  );
}

/**
 * Dars to'lovi endi formula bo'yicha: kurs narxi ÷ 12,5 × o'quvchi foizi (qat'iy stavka emas).
 * Hisob superadminning Oyliklar → O'qituvchilar sahifasida; bu yerda faqat qoldirilgan darslar hisobi boshlanadigan sana.
 */
function PayReport({ canEdit }: { canEdit: boolean }) {
  const [data, setData] = useState<LessonPay | null>(null);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(false);

  const load = useCallback(async () => {
    try { setError(""); setData(await getLessonPay(currentPeriod())); } catch (err) { setError(err instanceof Error ? err.message : "Yuklanmadi."); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  return (
    <div className="space-y-4">
      {error && <ErrorNote message={error} />}
      <div className="rounded-2xl border border-gray-200 bg-white p-5 text-sm text-gray-700">
        <p className="font-bold text-gray-900">Dars to‘lovi qanday hisoblanadi</p>
        <p className="mt-1">Bir dars = kurs narxi ÷ 12,5 × şu öquvçining foizi. Öqituvçi öquvçi kelgan darslar uçun oladi. Öquvçi kelmagan darsni support ötsa, şu summa supportga yoziladi.</p>
        <p className="mt-1 text-gray-500">Har öqituvçi va support bo‘yiça hisob: Oyliklar → O‘qituvçilar (foiz).</p>
        {data && <p className="mt-3 text-gray-600">Qoldirilgan darslar hisobi {day(data.settings.makeupFrom)} dan boşlanadi.
          {canEdit && <button type="button" className={`${secondaryButton} ml-3`} onClick={() => setEditing(true)}>Özgartiriş</button>}</p>}
      </div>
      {editing && data && <RatesDialog settings={data.settings} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); void load(); }} />}
    </div>
  );
}

function RatesDialog({ settings, onClose, onSaved }: { settings: MakeupSettings; onClose: () => void; onSaved: () => void }) {
  const [makeupFrom, setMakeupFrom] = useState(settings.makeupFrom);
  const { busy, error, submit } = useSubmit(onSaved);
  return (
    <Dialog title="Qoldirilgan darslar" description="Şu sanadan keyingi kelmagan darslar support navbatiga tüşadi." onClose={onClose}
      onSubmit={(event: FormEvent) => {
        event.preventDefault();
        void submit(() => saveMakeupSettings({ teacherRate: settings.teacherRate, makeupFrom }));
      }}>
      <label className="block"><span className="mb-1 block text-sm font-semibold text-gray-700">Qoldirilgan darslar hisobi şu sanadan boşlanadi</span><input type="date" value={makeupFrom} onChange={(event) => setMakeupFrom(event.target.value)} className={inputClass} /></label>
      {error && <ErrorNote message={error} />}
      <div className="flex justify-end gap-2"><button type="button" className={secondaryButton} onClick={onClose}>Bekor</button><button type="submit" disabled={busy} className={primaryButton}>Saqlaş</button></div>
    </Dialog>
  );
}
