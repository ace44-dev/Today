import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ClipboardCheck } from "lucide-react";
import {
  getDesk, getDeskSettings, getDeskSheet, saveDeskSettings, saveDeskSheet,
  type AttendanceSettings, type DeskLesson, type DeskMark, type DeskSheet,
} from "../services/attendanceApi";
import { getUserRole } from "../services/auth";
import { ErrorNote } from "./studentUi";
import { Badge, Dialog, EmptyState, inputClass, money, PageHeader, primaryButton, secondaryButton, todayIso } from "./ui";

const STATE: Record<DeskLesson["state"], { label: string; badge: string }> = {
  taken: { label: "Davomat olingan", badge: "bg-green-100 text-green-700" },
  overdue: { label: "Davomat olinmagan!", badge: "bg-red-100 text-red-700" },
  started: { label: "Dars boshlangan", badge: "bg-amber-100 text-amber-800" },
  upcoming: { label: "Hali boshlanmagan", badge: "bg-gray-100 text-gray-600" },
};
const ROLE: Record<string, string> = { teacher: "O‘qituvchi", manager: "Menejer", superadmin: "Superadmin" };
const MARKS: { value: DeskMark; label: string; active: string }[] = [
  { value: "present", label: "Keldi", active: "border-green-600 bg-green-600 text-white" },
  { value: "late", label: "Kechikdi", active: "border-amber-500 bg-amber-500 text-white" },
  { value: "absent", label: "Kelmadi", active: "border-red-600 bg-red-600 text-white" },
];

/** Davomat stoli: o'qituvchi davomat olmagan darslar uchun menejer davomatni o'zi oladi (KPI menejerga yoziladi). */
export default function AttendanceDeskPage() {
  const [date, setDate] = useState(todayIso());
  const [items, setItems] = useState<DeskLesson[]>([]);
  const [settings, setSettings] = useState<AttendanceSettings | null>(null);
  const [error, setError] = useState("");
  const [target, setTarget] = useState<DeskLesson | null>(null);
  const [editSettings, setEditSettings] = useState(false);
  const isAdmin = getUserRole() === "superadmin";

  const load = useCallback(async () => {
    try { setError(""); setItems(await getDesk(date)); setSettings(await getDeskSettings()); } catch (err) { setError(err instanceof Error ? err.message : "Yuklanmadi."); }
  }, [date]);
  useEffect(() => { void load(); const timer = window.setInterval(() => void load(), 60_000); return () => window.clearInterval(timer); }, [load]);

  const overdue = items.filter((item) => item.state === "overdue").length;

  return (
    <div className="space-y-5">
      <PageHeader
        icon={<ClipboardCheck size={22} />}
        title="Davomat olish"
        description={settings ? `Dars boshlanganidan ${settings.graceMinutes} daqiqa o‘tib davomat olinmasa, menejerga xabar boradi. Davomatni olgan kishiga KPI yoziladi.` : undefined}
        actions={<>
          <input type="date" value={date} max={todayIso()} onChange={(event) => event.target.value && setDate(event.target.value)} className={`${inputClass} w-44`} aria-label="Sana" />
          {isAdmin && <button type="button" className={secondaryButton} onClick={() => setEditSettings(true)}>Sozlamalar</button>}
        </>}
      />
      {error && <ErrorNote message={error} />}
      {overdue > 0 && <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700" role="alert">{overdue} ta darsda davomat olinmagan — pastdan davomatni oling.</p>}

      {items.length === 0 ? (
        <EmptyState icon={<ClipboardCheck size={22} />} title="Bu kunda dars yo‘q" text="Jadvalda shu kun uchun faol o‘quvchisi bor dars topilmadi." />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
          <table className="w-full min-w-[820px] text-left text-sm">
            <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
              <tr><th className="px-4 py-3">Vaqt</th><th className="px-4 py-3">Guruh</th><th className="px-4 py-3">O‘qituvchi</th><th className="px-4 py-3">Holat</th><th className="px-4 py-3">Davomatni oldi</th><th className="px-4 py-3" /></tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {items.map((item) => (
                <tr key={`${item.groupId}-${item.start}`}>
                  <td className="px-4 py-3 font-semibold text-gray-900">{item.start}–{item.end}</td>
                  <td className="px-4 py-3 text-gray-700">{item.groupName}<div className="text-xs text-gray-400">{item.studentCount} ta o‘quvchi</div></td>
                  <td className="px-4 py-3 text-gray-600">{item.teacherName}</td>
                  <td className="px-4 py-3"><Badge className={STATE[item.state].badge}>{STATE[item.state].label}</Badge></td>
                  <td className="px-4 py-3 text-gray-600">{item.takenByName ? `${item.takenByName} (${ROLE[item.takenByRole ?? ""] ?? item.takenByRole})` : "—"}</td>
                  <td className="px-4 py-3 text-right">
                    <button type="button" className={item.state === "overdue" ? primaryButton : secondaryButton} onClick={() => setTarget(item)}>{item.state === "taken" ? "Ko‘rish / tuzatish" : "Davomat olish"}</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {target && <SheetDialog lesson={target} date={date} onClose={() => setTarget(null)} onSaved={() => { setTarget(null); void load(); }} />}
      {editSettings && settings && <SettingsDialog settings={settings} onClose={() => setEditSettings(false)} onSaved={() => { setEditSettings(false); void load(); }} />}
    </div>
  );
}

function SheetDialog({ lesson, date, onClose, onSaved }: { lesson: DeskLesson; date: string; onClose: () => void; onSaved: () => void }) {
  const [sheet, setSheet] = useState<DeskSheet | null>(null);
  const [marks, setMarks] = useState<Record<number, DeskMark>>({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    getDeskSheet(lesson.groupId, date)
      .then((data) => { setSheet(data); setMarks(Object.fromEntries(data.students.map((student) => [student.id, student.attendance]))); })
      .catch((err) => setError(err instanceof Error ? err.message : "Yuklanmadi."));
  }, [lesson.groupId, date]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!sheet) return;
    setBusy(true); setError("");
    try {
      await saveDeskSheet({ groupId: lesson.groupId, date, entries: sheet.students.map((student) => ({ studentId: student.id, attendance: marks[student.id] ?? "present" })) });
      onSaved();
    } catch (err) { setError(err instanceof Error ? err.message : "Saqlanmadi."); setBusy(false); }
  };
  const absent = Object.values(marks).filter((mark) => mark === "absent").length;

  return (
    <Dialog wide title={`${lesson.groupName} — davomat`} description={`${lesson.start} · ${lesson.teacherName} · ${date.split("-").reverse().join(".")}`} onClose={onClose} onSubmit={submit}>
      {!sheet && !error && <p className="text-sm text-gray-500">Yuklanmoqda…</p>}
      {sheet && (
        <>
          <div className="flex gap-2">
            <button type="button" className={secondaryButton} onClick={() => setMarks(Object.fromEntries(sheet.students.map((student) => [student.id, "present" as DeskMark])))}>Hammasi keldi</button>
          </div>
          <ul className="divide-y divide-gray-100 rounded-xl border border-gray-200">
            {sheet.students.map((student) => (
              <li key={student.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                <span className="text-sm font-semibold text-gray-900">{student.fullName}</span>
                <span className="flex gap-1.5">
                  {MARKS.map((mark) => (
                    <button key={mark.value} type="button" onClick={() => setMarks((current) => ({ ...current, [student.id]: mark.value }))}
                      className={`h-8 rounded-lg border px-3 text-xs font-semibold transition ${marks[student.id] === mark.value ? mark.active : "border-gray-200 bg-white text-gray-600 hover:border-gray-400"}`}>{mark.label}</button>
                  ))}
                </span>
              </li>
            ))}
          </ul>
          {absent > 0 && <p className="text-sm text-gray-600">{absent} ta o‘quvchi kelmadi — ularning darsi support teacherning “Qoldirilgan darslar” bo‘limiga tushadi.</p>}
        </>
      )}
      {error && <ErrorNote message={error} />}
      <div className="flex justify-end gap-2"><button type="button" className={secondaryButton} onClick={onClose}>Bekor</button><button type="submit" disabled={busy || !sheet} className={primaryButton}>Davomatni saqlash</button></div>
    </Dialog>
  );
}

function SettingsDialog({ settings, onClose, onSaved }: { settings: AttendanceSettings; onClose: () => void; onSaved: () => void }) {
  const [grace, setGrace] = useState(String(settings.graceMinutes));
  const [teacherKpi, setTeacherKpi] = useState(String(settings.teacherKpi));
  const [managerKpi, setManagerKpi] = useState(String(settings.managerKpi));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const field = (label: string, value: string, set: (value: string) => void, hint?: string) => (
    <label className="block"><span className="mb-1 block text-sm font-semibold text-gray-700">{label}</span><input type="number" min={0} step={1} value={value} onChange={(event) => set(event.target.value)} className={inputClass} />{hint && <span className="mt-1 block text-xs text-gray-500">{hint}</span>}</label>
  );
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const [graceMinutes, teacher, manager] = [grace, teacherKpi, managerKpi].map(Number);
    if (![graceMinutes, teacher, manager].every((value) => Number.isInteger(value) && value >= 0) || graceMinutes < 1 || graceMinutes > 180) return setError("Daqiqa 1–180 oralig‘ida, KPI esa butun va manfiy bo‘lmagan son bo‘lsin.");
    setBusy(true); setError("");
    try { await saveDeskSettings({ graceMinutes, teacherKpi: teacher, managerKpi: manager }); onSaved(); } catch (err) { setError(err instanceof Error ? err.message : "Saqlanmadi."); setBusy(false); }
  };
  return (
    <Dialog title="Davomat sozlamalari" description="KPI summasi bitta darsning davomati uchun, davomatni birinchi olgan kishiga yoziladi." onClose={onClose} onSubmit={submit}>
      {field("Xabar berish muddati (daqiqa)", grace, setGrace, "Dars boshlanganidan keyin shuncha daqiqada davomat olinmasa menejerga xabar boradi.")}
      <div className="grid grid-cols-2 gap-3">{field("O‘qituvchi KPI (so‘m)", teacherKpi, setTeacherKpi)}{field("Menejer KPI (so‘m)", managerKpi, setManagerKpi)}</div>
      <p className="text-xs text-gray-500">Hozir: o‘qituvchi {money(settings.teacherKpi)}, menejer {money(settings.managerKpi)}.</p>
      {error && <ErrorNote message={error} />}
      <div className="flex justify-end gap-2"><button type="button" className={secondaryButton} onClick={onClose}>Bekor</button><button type="submit" disabled={busy} className={primaryButton}>Saqlash</button></div>
    </Dialog>
  );
}
