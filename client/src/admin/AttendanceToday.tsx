import { displayPhone, telHref } from "../lib/phone";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ClipboardCheck, Phone, RefreshCw, UserX } from "lucide-react";
import {
  getAbsentStudents, getDesk, getDeskSettings, getDeskSheet, saveAbsenceContact, saveDeskSettings, saveDeskSheet,
  type AbsentStudent, type AttendanceSettings, type DeskLesson, type DeskMark, type DeskSheet,
} from "../services/attendanceApi";
import { getUserRole } from "../services/auth";
import { ErrorNote } from "./studentUi";
import { Badge, Dialog, EmptyState, inputClass, primaryButton, secondaryButton, todayIso } from "./ui";

const STATE: Record<DeskLesson["state"], { label: string; badge: string }> = {
  taken: { label: "Davomat olingan", badge: "bg-green-100 text-green-700" },
  overdue: { label: "Muddat ötdi: davomat olinmagan", badge: "bg-red-100 text-red-700" },
  started: { label: "Dars boşlangan", badge: "bg-amber-100 text-amber-800" },
  upcoming: { label: "Hali boşlanmagan", badge: "bg-gray-100 text-gray-600" },
};
const ROLE: Record<string, string> = { teacher: "Öqituvçi", manager: "Menejer", superadmin: "Yoshulli" };
const MARKS: { value: DeskMark; label: string; active: string }[] = [
  { value: "present", label: "Keldi", active: "border-green-600 bg-green-600 text-white" },
  { value: "late", label: "Keçikdi", active: "border-amber-500 bg-amber-500 text-white" },
  { value: "absent", label: "Kelmadi", active: "border-red-600 bg-red-600 text-white" },
];

const dayText = (iso: string) => iso.split("-").reverse().join(".");

/** Dars boshlanishiga `graceMinutes` qo'shib, o'qituvchi davomat ola oladigan oxirgi vaqtni (HH:MM) qaytaradi. */
function deadlineText(start: string, graceMinutes: number) {
  const [hours, minutes] = start.split(":").map(Number);
  const total = hours * 60 + minutes + graceMinutes;
  return `${String(Math.floor(total / 60) % 24).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

function Chip({ label, value, tone = "text-gray-900" }: { label: string; value: number; tone?: string }) {
  return (
    <div className="rounded-xl border border-gray-200 bg-white px-4 py-3">
      <div className="text-xs font-semibold uppercase tracking-wide text-gray-500">{label}</div>
      <div className={`mt-1 text-2xl font-bold ${tone}`}>{value}</div>
    </div>
  );
}

/**
 * Bugungi davomat: darslar (xona, guruh, holat), muddati o'tib davomat olinmaganlarni menejer oladi (KPI menejerga yoziladi)
 * va kelmagan o'quvchilar: ularga darrov qo'ng'iroq qilib sababini bilish uchun hamma raqam shu yerda.
 */
export default function AttendanceToday() {
  const [date, setDate] = useState(todayIso());
  const [lessons, setLessons] = useState<DeskLesson[]>([]);
  const [absent, setAbsent] = useState<AbsentStudent[]>([]);
  const [settings, setSettings] = useState<AttendanceSettings | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [target, setTarget] = useState<DeskLesson | null>(null);
  const [editSettings, setEditSettings] = useState(false);
  const role = getUserRole();
  const isAdmin = role === "superadmin";
  const isToday = date === todayIso();

  const load = useCallback(async () => {
    try {
      setError("");
      const [desk, absentToday, config] = await Promise.all([getDesk(date), getAbsentStudents({ date }), getDeskSettings()]);
      setLessons(desk);
      setAbsent(absentToday);
      setSettings(config);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Yuklanmadi.");
    } finally {
      setLoading(false);
    }
  }, [date]);
  useEffect(() => { void load(); const timer = window.setInterval(() => void load(), 60_000); return () => window.clearInterval(timer); }, [load]);

  const overdue = lessons.filter((lesson) => lesson.state === "overdue").length;
  const taken = lessons.filter((lesson) => lesson.state === "taken").length;
  const when = isToday ? "Bugun" : dayText(date);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <input type="date" value={date} max={todayIso()} onChange={(event) => event.target.value && setDate(event.target.value)} className={inputClass} style={{ width: "11rem" }} aria-label="Sana" />
        {!isToday && <button type="button" className={secondaryButton} onClick={() => setDate(todayIso())}>Bugunga qaytiş</button>}
        <button type="button" className={secondaryButton} onClick={() => void load()} aria-label="Yangilaş"><RefreshCw size={16} /></button>
        {isAdmin && <button type="button" className={`${secondaryButton} ml-auto`} onClick={() => setEditSettings(true)}>Muddat sozlamasi</button>}
      </div>
      {error && <ErrorNote message={error} />}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Chip label={`${when}gi darslar`} value={lessons.length} />
        <Chip label="Davomat olingan" value={taken} tone="text-green-700" />
        <Chip label="Olinmagan, muddat ötgan" value={overdue} tone={overdue ? "text-red-600" : "text-gray-900"} />
        <Chip label={`${when} kelmaganlar`} value={absent.length} tone={absent.length ? "text-amber-700" : "text-gray-900"} />
      </div>

      {overdue > 0 && (
        <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700" role="alert">
          {overdue} ta darsda öqituvçi muddatda davomat olmadi. Davomatni siz oling, KPI sizga yoziladi.
        </p>
      )}

      <section className="space-y-2" aria-label="Darslar">
        <h3 className="text-base font-bold text-gray-900">{when}gi darslar</h3>
        {lessons.length === 0 && !loading ? (
          <EmptyState icon={<ClipboardCheck size={22} />} title="Bu kunda dars yöq" text="Jadvalda şu kun uçun faol öquvçisi bor dars topilmadi." />
        ) : (
          <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
            <table className="hr-att-table att-lessons w-full min-w-[760px] text-left text-sm">
              <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
                <tr><th className="px-4 py-3">Vaqt</th><th className="px-4 py-3">Xona</th><th className="px-4 py-3">Guruh</th><th className="px-4 py-3">Öqituvçi</th><th className="px-4 py-3">Holat</th><th className="px-4 py-3 text-right">Amal</th></tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {lessons.map((lesson) => {
                  const canTake = lesson.state === "overdue" || lesson.state === "taken" || isAdmin;
                  return (
                    <tr key={`${lesson.groupId}-${lesson.start}`} className={`hr-att-row${lesson.state === "overdue" ? " bg-red-50/60" : ""}`}>
                      <td data-label="Vaqt" className="whitespace-nowrap px-4 py-3 font-semibold text-gray-900">{lesson.start}–{lesson.end}</td>
                      <td data-label="Xona" className="whitespace-nowrap px-4 py-3 text-gray-700">{lesson.roomName ?? <span className="text-gray-400">—</span>}</td>
                      <td data-label="Guruh" className="px-4 py-3 text-gray-900">{lesson.groupName}<div className="text-xs text-gray-400">{lesson.studentCount} ta öquvçi</div></td>
                      <td data-label="Öqituvçi" className="px-4 py-3 text-gray-600">{lesson.teacherName}</td>
                      <td data-label="Holat" className="px-4 py-3">
                        <Badge className={STATE[lesson.state].badge}>{STATE[lesson.state].label}</Badge>
                        {lesson.state === "taken" && lesson.takenByName && <div className="mt-1 text-xs text-gray-500">{lesson.takenByName} ({ROLE[lesson.takenByRole ?? ""] ?? lesson.takenByRole})</div>}
                        {isToday && settings && (lesson.state === "started" || lesson.state === "upcoming") && <div className="mt-1 text-xs text-gray-500">Öqituvçi {deadlineText(lesson.start, settings.graceMinutes)} gaça oladi</div>}
                      </td>
                      <td data-label="Amal" className="px-4 py-3 text-right">
                        {canTake ? (
                          <button type="button" className={lesson.state === "overdue" ? primaryButton : secondaryButton} onClick={() => setTarget(lesson)}>
                            {lesson.state === "taken" ? "Köriş / tuzatiş" : "Davomat oliş"}
                          </button>
                        ) : <span className="text-xs text-gray-400">Muddat ötgaç</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="space-y-2" aria-label="Kelmaganlar">
        <h3 className="text-base font-bold text-gray-900">{when} kelmaganlar: boğlaniş kerak</h3>
        <p className="text-sm text-gray-500">Qönğiroq qilib sababini bilib oling va izohga yozing: kim bilan gaplaşdingiz, nima dedi. Raqamlar anketada: avval özi, keyin ota va ona.{settings ? ` Davomat olinganidan keyin ${settings.contactMinutes} daqiqa içida yozilsa KPI yoziladi.` : ""}</p>
        {absent.length === 0 && !loading ? (
          <EmptyState icon={<UserX size={40} />} title="Kelmaganlar yöq" text="Davomati olingan darslarda kelmagan deb belgilangan öquvçi topilmadi." />
        ) : (
          <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
                <tr><th className="px-4 py-3">Öquvçi</th><th className="px-4 py-3">Guruh</th><th className="px-4 py-3">Qönğiroq uçun raqamlar</th><th className="px-4 py-3">Izoh (nima deyildi)</th></tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {absent.map((student) => (
                  <tr key={student.id}>
                    <td className="px-4 py-3 align-top font-semibold text-gray-900">{student.fullName}{student.note && <div className="text-xs font-normal text-gray-500">{student.note}</div>}</td>
                    <td className="px-4 py-3 align-top text-gray-700">{student.groupName}<div className="text-xs text-gray-400">{[student.start, student.roomName].filter(Boolean).join(" · ")}</div></td>
                    <td className="px-4 py-3">
                      {student.contacts.length === 0 ? <span className="text-gray-400">Anketada telefon yöq</span> : (
                        <ul className="space-y-1">
                          {student.contacts.map((contact) => (
                            <li key={`${contact.label}-${contact.phone}`} className="flex items-center gap-2">
                              <span className="w-28 shrink-0 truncate text-xs text-gray-500" title={contact.label}>{contact.label}</span>
                              <a href={telHref(contact.phone)} className="inline-flex items-center gap-1 font-medium text-green-700 hover:underline"><Phone size={13} />{displayPhone(contact.phone)}</a>
                            </li>
                          ))}
                        </ul>
                      )}
                    </td>
                    <td className="px-4 py-3 align-top"><ContactNote student={student} onSaved={() => void load()} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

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
              <li key={student.id} className="att-student flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                <span className="text-sm font-semibold text-gray-900">{student.fullName}</span>
                <span className="att-marks flex gap-1.5">
                  {MARKS.map((mark) => (
                    <button key={mark.value} type="button" onClick={() => setMarks((current) => ({ ...current, [student.id]: mark.value }))}
                      className={`att-mark h-8 rounded-lg border px-3 text-xs font-semibold transition ${marks[student.id] === mark.value ? mark.active : "border-gray-200 bg-white text-gray-600 hover:border-gray-400"}`}>{mark.label}</button>
                  ))}
                </span>
              </li>
            ))}
          </ul>
          {absent > 0 && <p className="text-sm text-gray-600">{absent} ta öquvçi kelmadi — ularning darsi support teacherning “Qoldirilgan darslar” bölimiga tuşadi.</p>}
        </>
      )}
      {error && <ErrorNote message={error} />}
      <div className="flex justify-end gap-2"><button type="button" className={secondaryButton} onClick={onClose}>Bekor</button><button type="submit" disabled={busy || !sheet} className={primaryButton}>Davomatni saqlaş</button></div>
    </Dialog>
  );
}

function SettingsDialog({ settings, onClose, onSaved }: { settings: AttendanceSettings; onClose: () => void; onSaved: () => void }) {
  const [grace, setGrace] = useState(String(settings.graceMinutes));
  const [warn, setWarn] = useState(String(settings.warnMinutes));
  const [contact, setContact] = useState(String(settings.contactMinutes));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const field = (label: string, value: string, set: (value: string) => void, hint?: string) => (
    <label className="block"><span className="mb-1 block text-sm font-semibold text-gray-700">{label}</span><input type="number" min={0} step={1} value={value} onChange={(event) => set(event.target.value)} className={inputClass} />{hint && <span className="mt-1 block text-xs text-gray-500">{hint}</span>}</label>
  );
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const graceMinutes = Number(grace), warnMinutes = Number(warn), contactMinutes = Number(contact);
    if (!Number.isInteger(graceMinutes) || graceMinutes < 1 || graceMinutes > 180) return setError("Daqiqa 1–180 oraliğida butun son bölsin.");
    if (!Number.isInteger(warnMinutes) || warnMinutes < 1 || warnMinutes >= graceMinutes) return setError("Ogohlantiriş menejer davomat oladigan vaqtdan oldin bölsin.");
    if (!Number.isInteger(contactMinutes) || contactMinutes < 5 || contactMinutes > 240) return setError("Boğlaniş muddati 5–240 daqiqa bölsin.");
    setBusy(true); setError("");
    try { await saveDeskSettings({ graceMinutes, warnMinutes, contactMinutes }); onSaved(); } catch (err) { setError(err instanceof Error ? err.message : "Saqlanmadi."); setBusy(false); }
  };
  return (
    <Dialog title="Davomat sozlamalari" description="Davomat uçun KPI summasi “KPI → Qoidalar” bölimida belgilanadi." onClose={onClose} onSubmit={submit}>
      {field("Ogohlantiriş (daqiqa)", warn, setWarn, "Dars boşlanganidan keyin şunça daqiqada davomat olinmasa, guruh menejeri va o‘qituvçiga ogohlantiriş boradi.")}
      {field("Davomatni menejer oladi (daqiqa)", grace, setGrace, "Şunça daqiqadan keyin o‘qituvçi davomat ola olmaydi, uni menejer oladi.")}
      {field("Kelmaganlar bilan boğlaniş (daqiqa)", contact, setContact, "Davomat olinganidan keyin şu vaqt içida izoh yozilsa, menejerga KPI yoziladi.")}
      {error && <ErrorNote message={error} />}
      <div className="flex justify-end gap-2"><button type="button" className={secondaryButton} onClick={onClose}>Bekor</button><button type="submit" disabled={busy} className={primaryButton}>Saqlaş</button></div>
    </Dialog>
  );
}

/** "Bog'lanish kerak": menejer kelmagan o'quvchi bo'yicha izoh yozadi (muddat ichida yozsa KPI). */
function ContactNote({ student, onSaved }: { student: AbsentStudent; onSaved: () => void }) {
  const [note, setNote] = useState(student.contactNote ?? "");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [now] = useState(() => Date.now());
  const deadline = student.contactDeadline ? new Date(student.contactDeadline) : null;
  const time = (d: Date) => d.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });
  const save = async () => {
    setBusy(true); setError("");
    try { await saveAbsenceContact(student.entryId, note); onSaved(); } catch (err) { setError(err instanceof Error ? err.message : "Saqlanmadi."); } finally { setBusy(false); }
  };
  return (
    <div className="min-w-[240px] space-y-1">
      <textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} className={`${inputClass} h-auto py-2`} placeholder="Masalan: onasi bilan gaplaşdim, kasal, ertaga keladi" aria-label={`${student.fullName}: izoh`} />
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <button type="button" disabled={busy || note.trim() === (student.contactNote ?? "")} onClick={() => void save()} className={secondaryButton}>Saqlaş</button>
        {student.contactAt
          ? <span className="text-green-700">Yozildi: {student.contactByName ?? ""}, {time(new Date(student.contactAt))}{deadline && new Date(student.contactAt) > deadline ? " (muddatdan keyin)" : ""}</span>
          : deadline && <span className={now > deadline.getTime() ? "font-semibold text-red-600" : "text-amber-700"}>{now > deadline.getTime() ? `Muddat ötdi (${time(deadline)})` : `${time(deadline)} gaça yozing`}</span>}
      </div>
      {error && <p className="text-xs text-red-600">{error}</p>}
    </div>
  );
}
